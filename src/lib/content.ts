import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import {
  extractMentionRefsFromMarkdown,
  parseHighlightMarkdown,
  parseNoteMarkdown,
  resolveFilePathToMentionTarget,
  resolveMentionTarget,
} from "./mentions.ts";
import type {
  JsonCanvasDocument,
  JsonCanvasEdge,
  JsonCanvasNode,
  MentionCatalog,
  MentionTarget,
  PostDocument,
  PostMeta,
  WhiteboardData,
  YearGroup,
} from "./types";

const CONTENT_DIR = path.join(process.cwd(), "content");
const POSTS_DIR = path.join(CONTENT_DIR, "posts");
const WHITEBOARDS_DIR = path.join(CONTENT_DIR, "whiteboards");
const ABOUT_PATH = path.join(CONTENT_DIR, "ABOUT.md");

interface RawFrontmatter {
  title?: unknown;
  date?: unknown;
  createdTime?: unknown;
  summary?: unknown;
  whiteboard?: unknown;
  hidden?: unknown;
}

function normalizeDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
  }
  return "";
}

function parseDateParts(date: string): { year: string; monthDay: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return { year: "Other", monthDay: "" };
  }
  return {
    year: match[1],
    monthDay: `${match[2]}-${match[3]}`,
  };
}

function normalizeWhiteboardFilename(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const base = trimmed.endsWith(".canvas") ? trimmed : `${trimmed}.canvas`;
  const resolved = path.basename(base);
  if (resolved !== base || resolved.startsWith(".")) return undefined;
  return resolved;
}

function loadWhiteboard(filename?: string): WhiteboardData | null {
  if (!filename) return null;
  const safeName = normalizeWhiteboardFilename(filename);
  if (!safeName) return null;

  const fullPath = path.resolve(WHITEBOARDS_DIR, safeName);
  const rootDir = path.resolve(WHITEBOARDS_DIR) + path.sep;
  if (!fullPath.startsWith(rootDir)) return null;
  if (!fs.existsSync(fullPath)) return null;

  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<JsonCanvasDocument>;
    const nodes: JsonCanvasNode[] = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    const edges: JsonCanvasEdge[] = Array.isArray(parsed.edges) ? parsed.edges : [];
    return {
      filename: safeName,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      canvas: { ...parsed, nodes, edges },
    };
  } catch {
    return null;
  }
}

function whiteboardExists(filename?: string): boolean {
  if (!filename) return false;
  const safeName = normalizeWhiteboardFilename(filename);
  if (!safeName) return false;
  const fullPath = path.resolve(WHITEBOARDS_DIR, safeName);
  const rootDir = path.resolve(WHITEBOARDS_DIR) + path.sep;
  return fullPath.startsWith(rootDir) && fs.existsSync(fullPath);
}

function walkMarkdownFiles(
  dirPath: string,
  relPrefix: string,
): Array<{ fullPath: string; relPath: string }> {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  const results: Array<{ fullPath: string; relPath: string }> = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(dirPath, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(fullPath, relPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      results.push({ fullPath, relPath });
    }
  }
  return results;
}

export function loadAllMentionTargets(
  contentRoot: string = CONTENT_DIR,
): MentionCatalog {
  const catalog: MentionCatalog = {};

  const addTarget = (target: MentionTarget) => {
    catalog[target.key] = target;
  };

  // 1. Notes (`content/notes/**/*.md`) and Posts (`content/posts/**/*.md`)
  for (const folder of ["notes", "posts"] as const) {
    const files = walkMarkdownFiles(path.join(contentRoot, folder), folder);
    for (const file of files) {
      try {
        const raw = fs.readFileSync(file.fullPath, "utf8");
        const { data, content } = matter(raw);
        addTarget(
          parseNoteMarkdown(
            content,
            (data ?? {}) as Record<string, unknown>,
            file.relPath,
            raw,
          ),
        );
      } catch {
        // Skip unreadable or malformed markdown files.
      }
    }
  }

  // 2. Flat highlights (`content/highlights/**/*.md`)
  for (const file of walkMarkdownFiles(
    path.join(contentRoot, "highlights"),
    "highlights",
  )) {
    try {
      const raw = fs.readFileSync(file.fullPath, "utf8");
      const { data, content } = matter(raw);
      addTarget(
        parseHighlightMarkdown(
          content,
          (data ?? {}) as Record<string, unknown>,
          file.relPath,
          raw,
        ),
      );
    } catch {
      // Skip unreadable highlight files.
    }
  }

  // 3. Quipu book highlights (`content/books/<Book>/highlights/**/*.md`)
  const booksDir = path.join(contentRoot, "books");
  if (fs.existsSync(booksDir)) {
    const bookDirs = fs
      .readdirSync(booksDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const bookDir of bookDirs) {
      const hlDir = path.join(booksDir, bookDir.name, "highlights");
      const relPrefix = `books/${bookDir.name}/highlights`;
      for (const file of walkMarkdownFiles(hlDir, relPrefix)) {
        try {
          const raw = fs.readFileSync(file.fullPath, "utf8");
          const { data, content } = matter(raw);
          const fm = { ...(data ?? {}) } as Record<string, unknown>;
          if (!fm.book && !fm.source && !fm.conversation) {
            fm.book = bookDir.name;
          }
          addTarget(parseHighlightMarkdown(content, fm, file.relPath, raw));
        } catch {
          // Skip unreadable highlight files.
        }
      }
    }
  }

  // 4. Quipu AI highlights (`content/ai/highlights/**/*.md`)
  for (const file of walkMarkdownFiles(
    path.join(contentRoot, "ai", "highlights"),
    "ai/highlights",
  )) {
    try {
      const raw = fs.readFileSync(file.fullPath, "utf8");
      const { data, content } = matter(raw);
      addTarget(
        parseHighlightMarkdown(
          content,
          (data ?? {}) as Record<string, unknown>,
          file.relPath,
          raw,
        ),
      );
    } catch {
      // Skip unreadable highlight files.
    }
  }

  return catalog;
}

export function collectMentionCatalogForPost(
  content: string,
  whiteboard: WhiteboardData | null,
  fullCatalog: MentionCatalog,
): MentionCatalog {
  const scoped: MentionCatalog = {};
  const queue: MentionTarget[] = [];

  const enqueue = (target: MentionTarget | null) => {
    if (!target || scoped[target.key]) return;
    scoped[target.key] = target;
    queue.push(target);
  };

  for (const ref of extractMentionRefsFromMarkdown(content)) {
    enqueue(resolveMentionTarget(ref.raw, fullCatalog, ref.preferredKind));
  }

  if (whiteboard) {
    for (const node of whiteboard.canvas.nodes) {
      if (node.type === "file" && typeof node.file === "string") {
        enqueue(resolveFilePathToMentionTarget(node.file, fullCatalog));
      }
    }
  }

  // Include transitive mentions inside referenced Note/Highlight cards.
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const ref of extractMentionRefsFromMarkdown(current.content)) {
      enqueue(resolveMentionTarget(ref.raw, fullCatalog, ref.preferredKind));
    }
  }

  return scoped;
}

function parseMarkdownFile(
  filePath: string,
  slug: string,
  options?: { isAbout?: boolean },
): PostDocument {
  const raw = fs.readFileSync(filePath, "utf8");
  const { data, content } = matter(raw);
  const fm = data as RawFrontmatter;

  const title =
    typeof fm.title === "string" && fm.title.trim().length > 0
      ? fm.title.trim()
      : options?.isAbout
        ? "About"
        : slug;
  const date = normalizeDate(fm.date);
  const { year, monthDay } = parseDateParts(date);
  const summary =
    typeof fm.summary === "string" && fm.summary.trim().length > 0
      ? fm.summary.trim()
      : undefined;
  const whiteboardFile = normalizeWhiteboardFilename(fm.whiteboard);
  const whiteboard = loadWhiteboard(whiteboardFile);
  const trimmedContent = content.trim();
  const fullCatalog = loadAllMentionTargets();
  const mentions = collectMentionCatalogForPost(
    trimmedContent,
    whiteboard,
    fullCatalog,
  );

  return {
    slug,
    title,
    date,
    year,
    monthDay,
    summary,
    whiteboardFile: whiteboard?.filename ?? whiteboardFile,
    hasWhiteboard: whiteboard !== null,
    isAbout: options?.isAbout,
    content: trimmedContent,
    whiteboard,
    mentions,
  };
}

export function getAboutPage(): PostDocument {
  if (!fs.existsSync(ABOUT_PATH)) {
    return {
      slug: "",
      title: "About",
      date: "",
      year: "",
      monthDay: "",
      hasWhiteboard: false,
      isAbout: true,
      content: "Welcome to Garden. Add your introduction in `content/ABOUT.md`.",
      whiteboard: null,
      mentions: {},
    };
  }
  return parseMarkdownFile(ABOUT_PATH, "", { isAbout: true });
}

export function getAllPostSlugs(): string[] {
  if (!fs.existsSync(POSTS_DIR)) return [];
  return fs
    .readdirSync(POSTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name.slice(0, -3))
    .sort();
}

export function getAllPostsMeta(): PostMeta[] {
  const slugs = getAllPostSlugs();
  const entries: Array<{ post: PostMeta; createdTime: string; hidden: boolean }> = slugs.map(
    (slug) => {
      const filePath = path.join(POSTS_DIR, `${slug}.md`);
      const raw = fs.readFileSync(filePath, "utf8");
      const { data } = matter(raw);
      const fm = data as RawFrontmatter;
      const title =
        typeof fm.title === "string" && fm.title.trim().length > 0
          ? fm.title.trim()
          : slug;
      const date = normalizeDate(fm.date);
      const createdTime =
        typeof fm.createdTime === "string" ? fm.createdTime.trim() : "";
      const { year, monthDay } = parseDateParts(date);
      const summary =
        typeof fm.summary === "string" && fm.summary.trim().length > 0
          ? fm.summary.trim()
          : undefined;
      const whiteboardFile = normalizeWhiteboardFilename(fm.whiteboard);

      return {
        post: {
          slug,
          title,
          date,
          year,
          monthDay,
          summary,
          whiteboardFile,
          hasWhiteboard: whiteboardExists(whiteboardFile),
        },
        createdTime,
        hidden: fm.hidden === true,
      };
    },
  );

  return entries
    .filter((entry) => !entry.hidden)
    .sort((a, b) => {
      if (a.post.date !== b.post.date) {
        return b.post.date.localeCompare(a.post.date);
      }
      if (a.createdTime && b.createdTime && a.createdTime !== b.createdTime) {
        return b.createdTime.localeCompare(a.createdTime);
      }
      return a.post.slug.localeCompare(b.post.slug);
    })
    .map((entry) => entry.post);
}

export function getPostsGroupedByYear(): YearGroup[] {
  const posts = getAllPostsMeta();
  const map = new Map<string, PostMeta[]>();

  for (const post of posts) {
    const key = post.year || "Other";
    const list = map.get(key);
    if (list) {
      list.push(post);
    } else {
      map.set(key, [post]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (a === "Other") return 1;
      if (b === "Other") return -1;
      return b.localeCompare(a);
    })
    .map(([year, groupPosts]) => ({ year, posts: groupPosts }));
}

export function getPostBySlug(slug: string): PostDocument | null {
  const safeSlug = path.basename(slug);
  if (!safeSlug || safeSlug !== slug || safeSlug.startsWith(".")) return null;

  const filePath = path.resolve(POSTS_DIR, `${safeSlug}.md`);
  const rootDir = path.resolve(POSTS_DIR) + path.sep;
  if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) return null;

  return parseMarkdownFile(filePath, safeSlug);
}
