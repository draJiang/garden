import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import type {
  JsonCanvasDocument,
  JsonCanvasEdge,
  JsonCanvasNode,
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
  summary?: unknown;
  whiteboard?: unknown;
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
    content: content.trim(),
    whiteboard,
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
  const posts: PostMeta[] = slugs.map((slug) => {
    const filePath = path.join(POSTS_DIR, `${slug}.md`);
    const raw = fs.readFileSync(filePath, "utf8");
    const { data } = matter(raw);
    const fm = data as RawFrontmatter;
    const title =
      typeof fm.title === "string" && fm.title.trim().length > 0
        ? fm.title.trim()
        : slug;
    const date = normalizeDate(fm.date);
    const { year, monthDay } = parseDateParts(date);
    const summary =
      typeof fm.summary === "string" && fm.summary.trim().length > 0
        ? fm.summary.trim()
        : undefined;
    const whiteboardFile = normalizeWhiteboardFilename(fm.whiteboard);

    return {
      slug,
      title,
      date,
      year,
      monthDay,
      summary,
      whiteboardFile,
      hasWhiteboard: whiteboardExists(whiteboardFile),
    };
  });

  return posts.sort((a, b) => {
    if (a.date !== b.date) {
      return b.date.localeCompare(a.date);
    }
    return a.slug.localeCompare(b.slug);
  });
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
