import type { MentionCatalog, MentionTarget, MentionTargetKind } from "./types";

export interface ExtractedMentionRef {
  raw: string;
  preferredKind?: MentionTargetKind;
  alias?: string;
}

export interface ParsedReadspaceReference {
  kind: MentionTargetKind;
  id: string;
  fallbackLabel?: string;
}

const WIKILINK_RE = /\[\[([^\]\n]+)\]\]/g;
const READSPACE_REF_SCHEME_RE = /^readspace-reference:(note|highlight)\/([^?#]+)(?:\?([^#]*))?$/i;
const QUIPU_HIGHLIGHT_URI_RE = /^quipu:\/\/highlight\/([^?#]+)/i;
const FRONTMATTER_WIKILINK_RE = /^\[\[([^\]|]+)(?:\\?\|([^\]]+))?\]\]$/;

export function normalizeContentPath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^(?:\.\/)+/, "")
    .replace(/^\/+/, "")
    .replace(/^content\//i, "")
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");
}

export function stripMarkdownExt(value: string): string {
  return value.replace(/\.md$/i, "");
}

export function basenameWithoutExt(relPath: string): string {
  const normalized = normalizeContentPath(relPath);
  const last = normalized.split("/").pop() ?? normalized;
  return stripMarkdownExt(last);
}

export function buildMentionKey(kind: MentionTargetKind, relPath: string): string {
  return `${kind}:${normalizeContentPath(relPath)}`;
}

function compactSingleLine(value: string, maxChars = 60): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  const chars = Array.from(cleaned);
  if (chars.length <= maxChars) return cleaned;
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join("").trimEnd()}…`;
}

function unwrapWikilinkValue(raw: string): string {
  const trimmed = raw.trim();
  const match = FRONTMATTER_WIKILINK_RE.exec(trimmed);
  if (!match) return trimmed;
  const alias = match[2]?.trim();
  if (alias) return alias;
  return basenameWithoutExt(match[1] ?? trimmed);
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseQuipuHighlightUriId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = QUIPU_HIGHLIGHT_URI_RE.exec(value.trim());
  if (!match?.[1]) return undefined;
  const decoded = safeDecodeURIComponent(match[1]).trim();
  return decoded || undefined;
}

export function parseReadspaceReferenceHref(
  href: string,
): ParsedReadspaceReference | null {
  const match = READSPACE_REF_SCHEME_RE.exec(href.trim());
  if (!match) return null;
  const kind = match[1]?.toLowerCase() as MentionTargetKind;
  const id = safeDecodeURIComponent(match[2] ?? "").trim();
  if (!id) return null;
  let fallbackLabel: string | undefined;
  if (match[3]) {
    const params = new URLSearchParams(match[3]);
    const label = params.get("label")?.trim();
    if (label) fallbackLabel = label;
  }
  return { kind, id, ...(fallbackLabel ? { fallbackLabel } : {}) };
}

export function parseNoteMarkdown(
  rawBody: string,
  frontmatter: Record<string, unknown>,
  relPath: string,
  rawMarkdown?: string,
): MentionTarget {
  const normalizedPath = normalizeContentPath(relPath);
  const stem = basenameWithoutExt(normalizedPath);
  const explicitId =
    typeof frontmatter.id === "string" && frontmatter.id.trim().length > 0
      ? frontmatter.id.trim()
      : undefined;
  const explicitTitle =
    typeof frontmatter.title === "string" && frontmatter.title.trim().length > 0
      ? frontmatter.title.trim()
      : undefined;
  const color =
    typeof frontmatter.color === "string" && frontmatter.color.trim().length > 0
      ? frontmatter.color.trim()
      : undefined;

  let body = rawBody.trim();
  let title = explicitTitle;

  if (!title) {
    const headingMatch = /^#\s+(.+?)\r?\n+([\s\S]*)$/.exec(body);
    if (headingMatch) {
      title = headingMatch[1]?.trim() || stem;
      body = (headingMatch[2] ?? "").trim();
    } else {
      const singleHeading = /^#\s+(.+)$/.exec(body);
      if (singleHeading) {
        title = singleHeading[1]?.trim() || stem;
        body = "";
      } else {
        title = stem || "Untitled note";
      }
    }
  }

  return {
    key: buildMentionKey("note", normalizedPath),
    kind: "note",
    relPath: normalizedPath,
    ...(explicitId ? { id: explicitId } : {}),
    title,
    label: title,
    content: body,
    ...(rawMarkdown !== undefined ? { rawMarkdown } : {}),
    ...(color ? { color } : {}),
  };
}

export function parseHighlightMarkdown(
  rawBody: string,
  frontmatter: Record<string, unknown>,
  relPath: string,
  rawMarkdown?: string,
): MentionTarget {
  const normalizedPath = normalizeContentPath(relPath);
  const stem = basenameWithoutExt(normalizedPath);
  const explicitId =
    (typeof frontmatter.id === "string" && frontmatter.id.trim()) ||
    parseQuipuHighlightUriId(frontmatter.uri) ||
    undefined;
  const color =
    typeof frontmatter.color === "string" && frontmatter.color.trim().length > 0
      ? frontmatter.color.trim()
      : undefined;

  let source: string | undefined;
  if (typeof frontmatter.book === "string" && frontmatter.book.trim()) {
    source = unwrapWikilinkValue(frontmatter.book);
  } else if (
    typeof frontmatter.conversation === "string" &&
    frontmatter.conversation.trim()
  ) {
    source = frontmatter.conversation.trim();
  } else if (
    typeof frontmatter.source === "string" &&
    frontmatter.source.trim() &&
    !/^(?:quipu:|epubcfi|https?:)/i.test(frontmatter.source.trim())
  ) {
    source = unwrapWikilinkValue(frontmatter.source);
  }

  const lines = rawBody.replace(/\r\n/g, "\n").trimStart().split("\n");
  const quoteLines: string[] = [];
  let cursor = 0;

  while (cursor < lines.length && lines[cursor]!.trim() === "") {
    cursor++;
  }

  if (cursor < lines.length && /^\s*>/.test(lines[cursor]!)) {
    while (cursor < lines.length && /^\s*>/.test(lines[cursor]!)) {
      quoteLines.push(lines[cursor]!.replace(/^\s*>\s?/, ""));
      cursor++;
    }
  }

  let quote = quoteLines.join("\n").trim();
  let noteBody = lines.slice(cursor).join("\n").trim();

  if (!quote) {
    if (typeof frontmatter.quote === "string" && frontmatter.quote.trim()) {
      quote = frontmatter.quote.trim();
      noteBody = rawBody.trim();
    } else if (noteBody) {
      const splitIdx = noteBody.indexOf("\n\n");
      if (splitIdx !== -1) {
        quote = noteBody.slice(0, splitIdx).trim();
        noteBody = noteBody.slice(splitIdx + 2).trim();
      } else {
        quote = noteBody;
        noteBody = "";
      }
    }
  }

  const explicitTitle =
    typeof frontmatter.title === "string" && frontmatter.title.trim().length > 0
      ? frontmatter.title.trim()
      : undefined;

  const firstQuoteLine = quote.split("\n").find((line) => line.trim().length > 0) ?? "";
  const label =
    explicitTitle ||
    (firstQuoteLine ? compactSingleLine(firstQuoteLine, 60) : stem || "Highlight");
  const title = source || explicitTitle || stem || "Highlight";

  return {
    key: buildMentionKey("highlight", normalizedPath),
    kind: "highlight",
    relPath: normalizedPath,
    ...(explicitId ? { id: explicitId } : {}),
    title,
    label,
    ...(source ? { source } : {}),
    ...(quote ? { quote } : {}),
    content: noteBody,
    ...(rawMarkdown !== undefined ? { rawMarkdown } : {}),
    ...(color ? { color } : {}),
  };
}

export function inferKindFromRawRef(raw: string): MentionTargetKind {
  const normalized = normalizeContentPath(raw).toLowerCase();
  if (
    normalized.startsWith("highlights/") ||
    normalized.includes("/highlights/")
  ) {
    return "highlight";
  }
  return "note";
}

function splitWikilinkInner(inner: string): { target: string; alias?: string } {
  const match = /^([\s\S]*?)\\?\|([\s\S]*)$/.exec(inner);
  if (!match) {
    return { target: inner.trim() };
  }
  const target = (match[1] ?? "").trim();
  const alias = (match[2] ?? "").trim();
  return alias ? { target, alias } : { target };
}

function stripFragment(raw: string): string {
  const idx = raw.indexOf("#");
  return idx === -1 ? raw : raw.slice(0, idx);
}

function pickPreferred(
  candidates: MentionTarget[],
  preferredKind?: MentionTargetKind,
): MentionTarget | null {
  if (candidates.length === 0) return null;
  if (preferredKind) {
    const typed = candidates.find((c) => c.kind === preferredKind);
    if (typed) return typed;
  }
  return candidates[0] ?? null;
}

export function resolveMentionTarget(
  rawInput: string,
  catalog: MentionCatalog,
  preferredKind?: MentionTargetKind,
): MentionTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes("*")) return null;

  // 0. Direct canonical key hit (e.g. "note:notes/foo.md")
  if (catalog[trimmed]) {
    return catalog[trimmed]!;
  }

  const withoutFrag = stripFragment(trimmed).trim();
  if (!withoutFrag) return null;

  const normalized = normalizeContentPath(withoutFrag).toLowerCase();
  const normalizedNoExt = stripMarkdownExt(normalized);
  const rawLower = withoutFrag.toLowerCase();
  const all = Object.values(catalog);

  // 1. Exact relative path match (with or without .md)
  const exactPath = all.filter((item) => {
    const itemPath = normalizeContentPath(item.relPath).toLowerCase();
    return (
      itemPath === normalized ||
      stripMarkdownExt(itemPath) === normalizedNoExt
    );
  });
  if (exactPath.length > 0) return pickPreferred(exactPath, preferredKind);

  // 2. Explicit frontmatter/URI id match
  const byId = all.filter(
    (item) => item.id && item.id.toLowerCase() === rawLower,
  );
  if (byId.length > 0) return pickPreferred(byId, preferredKind);

  // 3. Relative path suffix match (e.g. "Dune/highlights/Water of Life")
  if (normalizedNoExt.includes("/")) {
    const suffixTarget = `/${normalizedNoExt}`;
    const bySuffix = all.filter((item) => {
      const itemNoExt = stripMarkdownExt(
        normalizeContentPath(item.relPath).toLowerCase(),
      );
      return itemNoExt.endsWith(suffixTarget);
    });
    if (bySuffix.length > 0) return pickPreferred(bySuffix, preferredKind);
  }

  // 4. Exact filename stem match
  const byStem = all.filter(
    (item) => basenameWithoutExt(item.relPath).toLowerCase() === normalizedNoExt,
  );
  if (byStem.length > 0) return pickPreferred(byStem, preferredKind);

  // 5. Exact title or label match
  const byTitle = all.filter(
    (item) =>
      item.title.toLowerCase() === rawLower ||
      item.label.toLowerCase() === rawLower,
  );
  if (byTitle.length > 0) return pickPreferred(byTitle, preferredKind);

  return null;
}

export function resolveFilePathToMentionTarget(
  filePath: string,
  catalog?: MentionCatalog,
): MentionTarget | null {
  if (!catalog || !filePath || filePath.includes("*")) return null;
  const normalized = normalizeContentPath(filePath).toLowerCase();
  if (!normalized) return null;
  const lastSegment = normalized.split("/").pop() ?? normalized;
  const hasNonMarkdownExt =
    /\.[a-z0-9]{1,10}$/i.test(lastSegment) && !lastSegment.endsWith(".md");
  if (hasNonMarkdownExt) return null;
  return resolveMentionTarget(filePath, catalog);
}

function stripCodeFromMarkdown(markdown: string): string {
  // Remove fenced code blocks (``` or ~~~) and inline code spans before scanning.
  return markdown
    .replace(/^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$/gm, "")
    .replace(/`[^`\n]+`/g, "");
}

export function extractMentionRefsFromMarkdown(
  markdown: string,
): ExtractedMentionRef[] {
  const stripped = stripCodeFromMarkdown(markdown);
  const refs: ExtractedMentionRef[] = [];

  WIKILINK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WIKILINK_RE.exec(stripped)) !== null) {
    // Skip Obsidian embeds `![[...]]`.
    if (match.index > 0 && stripped[match.index - 1] === "!") continue;
    const inner = match[1] ?? "";
    const { target, alias } = splitWikilinkInner(inner);
    if (!target) continue;
    refs.push({
      raw: target,
      preferredKind: inferKindFromRawRef(target),
      ...(alias ? { alias } : {}),
    });
  }

  const mdLinkRe = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  while ((match = mdLinkRe.exec(stripped)) !== null) {
    if (match.index > 0 && stripped[match.index - 1] === "!") continue;
    const label = match[1]?.trim();
    const href = match[2]?.trim() ?? "";
    const readspaceRef = parseReadspaceReferenceHref(href);
    if (readspaceRef) {
      refs.push({
        raw: readspaceRef.id,
        preferredKind: readspaceRef.kind,
        alias: label || readspaceRef.fallbackLabel,
      });
      continue;
    }
    if (href.startsWith("#") && href.length > 1) {
      refs.push({
        raw: safeDecodeURIComponent(href.slice(1)),
        ...(label ? { alias: label } : {}),
      });
    }
  }

  return refs;
}

interface MdastNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdastNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, string | undefined>;
  };
}

function collectNodeText(node: MdastNode): string {
  if (typeof node.value === "string") return node.value;
  if (!node.children) return "";
  return node.children.map(collectNodeText).join("");
}

function makeMentionMdastNode(
  label: string,
  kind: MentionTargetKind,
  target: MentionTarget | null,
): MdastNode {
  const props: Record<string, string | undefined> = {
    href: target ? `#mention:${encodeURIComponent(target.key)}` : "#mention-missing",
    "data-mention-kind": kind,
    "data-mention-label": label,
  };
  if (target) {
    props["data-mention-key"] = target.key;
  } else {
    props["data-mention-missing"] = "true";
  }
  return {
    type: "quipuMention",
    data: {
      hName: "a",
      hProperties: props,
    },
    children: [{ type: "text", value: label }],
  };
}

/**
 * Remark plugin that converts Obsidian `[[Wikilinks]]`, Quipu `readspace-reference:`
 * links, and matching `#id` anchor links into structured mention nodes while leaving
 * fenced code blocks, inline code, `![[embeds]]`, and normal links untouched.
 */
export function createRemarkMentionsPlugin(catalog: MentionCatalog) {
  return function remarkMentions() {
    function visit(node: MdastNode, insideLink = false) {
      if (!node.children || node.type === "code" || node.type === "inlineCode") {
        return;
      }

      const nextChildren: MdastNode[] = [];
      for (const child of node.children) {
        if (child.type === "link" && typeof child.url === "string") {
          const readspaceRef = parseReadspaceReferenceHref(child.url);
          if (readspaceRef) {
            const resolved = resolveMentionTarget(
              readspaceRef.id,
              catalog,
              readspaceRef.kind,
            );
            const rawText = collectNodeText(child).trim().replace(/^@/, "");
            const label =
              rawText ||
              resolved?.label ||
              readspaceRef.fallbackLabel ||
              readspaceRef.id;
            nextChildren.push(
              makeMentionMdastNode(label, resolved?.kind ?? readspaceRef.kind, resolved),
            );
            continue;
          }

          if (child.url.startsWith("#") && child.url.length > 1) {
            const refId = safeDecodeURIComponent(child.url.slice(1));
            const resolved = resolveMentionTarget(refId, catalog);
            if (resolved) {
              const rawText = collectNodeText(child).trim();
              nextChildren.push(
                makeMentionMdastNode(rawText || resolved.label, resolved.kind, resolved),
              );
              continue;
            }
          }

          visit(child, true);
          nextChildren.push(child);
          continue;
        }

        if (
          !insideLink &&
          child.type === "text" &&
          typeof child.value === "string" &&
          child.value.includes("[[")
        ) {
          const text = child.value;
          WIKILINK_RE.lastIndex = 0;
          let lastIndex = 0;
          let match: RegExpExecArray | null;
          let matchedAny = false;

          while ((match = WIKILINK_RE.exec(text)) !== null) {
            // Skip `![[embed]]`.
            if (match.index > 0 && text[match.index - 1] === "!") {
              continue;
            }
            const inner = match[1] ?? "";
            const { target: rawTarget, alias } = splitWikilinkInner(inner);
            if (!rawTarget) continue;

            matchedAny = true;
            if (match.index > lastIndex) {
              nextChildren.push({
                type: "text",
                value: text.slice(lastIndex, match.index),
              });
            }

            const preferredKind = inferKindFromRawRef(rawTarget);
            const resolved = resolveMentionTarget(rawTarget, catalog, preferredKind);
            const displayLabel =
              alias ||
              resolved?.label ||
              basenameWithoutExt(stripFragment(rawTarget)) ||
              rawTarget;
            nextChildren.push(
              makeMentionMdastNode(
                displayLabel,
                resolved?.kind ?? preferredKind,
                resolved,
              ),
            );
            lastIndex = match.index + match[0].length;
          }

          if (!matchedAny) {
            nextChildren.push(child);
          } else if (lastIndex < text.length) {
            nextChildren.push({ type: "text", value: text.slice(lastIndex) });
          }
          continue;
        }

        visit(child, insideLink);
        nextChildren.push(child);
      }

      node.children = nextChildren;
    }

    return (tree: MdastNode) => {
      visit(tree, false);
    };
  };
}

/**
 * Rewrites Obsidian `[[Wikilinks]]` and `readspace-reference:` links inside a card's
 * Markdown content into `[Label](#<canonical-key>)` links so `@quipu/ui`'s `DocumentView`
 * renders them as clickable `.quipu-reference-chip` buttons via `onOpenReference`.
 */
export function rewriteCardMarkdownMentions(
  markdown: string,
  catalog?: MentionCatalog,
): string {
  if (!catalog || !markdown) return markdown;
  const keys = Object.keys(catalog);
  if (keys.length === 0) return markdown;

  // Split by fenced code blocks and inline code so code stays untouched.
  const segments = markdown.split(/(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$|`[^`\n]+`)/gm);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      let out = segment.replace(/(!?)\[\[([^\]\n]+)\]\]/g, (full, bang: string, inner: string) => {
        if (bang === "!") return full;
        const { target: rawTarget, alias } = splitWikilinkInner(inner);
        if (!rawTarget) return full;
        const resolved = resolveMentionTarget(
          rawTarget,
          catalog,
          inferKindFromRawRef(rawTarget),
        );
        if (!resolved) return full;
        const label = (alias || resolved.label).replace(/[\[\]]/g, "");
        return `[${label}](#${encodeURIComponent(resolved.key)})`;
      });

      out = out.replace(
        /\[([^\]]+)\]\((readspace-reference:[^)\s]+)\)/gi,
        (full, rawLabel: string, href: string) => {
          const parsed = parseReadspaceReferenceHref(href);
          if (!parsed) return full;
          const resolved = resolveMentionTarget(parsed.id, catalog, parsed.kind);
          if (!resolved) return full;
          const label = rawLabel.trim().replace(/^@/, "") || resolved.label;
          return `[${label}](#${encodeURIComponent(resolved.key)})`;
        },
      );

      return out;
    })
    .join("");
}

export interface ViewportPlacementBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  center: { x: number; y: number };
}

export interface SimpleRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function estimateWrappedLineCount(text: string, unitsPerLine: number): number {
  const lines = text.split(/\r?\n/);
  let total = 0;
  for (const line of lines) {
    let units = 0;
    for (const ch of line) {
      const codePoint = ch.codePointAt(0) ?? 0;
      units += codePoint > 0x2e7f ? 2 : 1;
    }
    total += Math.max(1, Math.ceil(units / unitsPerLine));
  }
  return Math.max(1, total);
}

export function estimateMentionCardSize(target: MentionTarget): {
  width: number;
  height: number;
} {
  const width = 340;
  if (target.kind === "highlight") {
    const quoteText = target.quote ?? "";
    const noteText = target.content;
    const quoteLines = quoteText ? estimateWrappedLineCount(quoteText, 34) : 1;
    const noteLines =
      noteText.length > 0 ? estimateWrappedLineCount(noteText, 36) + 1 : 0;
    const estimated = 84 + quoteLines * 24 + noteLines * 22;
    return {
      width,
      height: Math.max(150, Math.min(420, Math.round(estimated / 10) * 10)),
    };
  }

  const lines = Math.max(2, Math.ceil(target.content.length / 38));
  const estimated = 104 + lines * 22;
  return {
    width,
    height: Math.max(180, Math.min(380, Math.round(estimated / 10) * 10)),
  };
}

/**
 * Computes a clean world-space frame for inserting a Mention card into the
 * current viewport, cascading slightly if another card already sits at the
 * exact insertion point.
 */
export function computeMentionInsertFrame(
  target: MentionTarget,
  viewport: ViewportPlacementBounds | null,
  existingCards: readonly SimpleRect[],
): SimpleRect {
  const { width, height } = estimateMentionCardSize(target);

  let baseX: number;
  let baseY: number;
  if (viewport && Number.isFinite(viewport.center.x) && Number.isFinite(viewport.center.y)) {
    baseX = Math.round(viewport.center.x - width / 2);
    baseY = Math.round(viewport.center.y - height / 2);
  } else if (existingCards.length > 0) {
    let maxRight = -Infinity;
    let sumCenterY = 0;
    for (const c of existingCards) {
      maxRight = Math.max(maxRight, c.x + c.width);
      sumCenterY += c.y + c.height / 2;
    }
    baseX = Math.round(maxRight + 40);
    baseY = Math.round(sumCenterY / existingCards.length - height / 2);
  } else {
    baseX = Math.round(-width / 2);
    baseY = Math.round(-height / 2);
  }

  const step = 28;
  const maxAttempts = 12;
  let x = baseX;
  let y = baseY;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const collides = existingCards.some(
      (card) => Math.abs(card.x - x) < 22 && Math.abs(card.y - y) < 22,
    );
    if (!collides) break;
    x = baseX + (attempt + 1) * step;
    y = baseY + (attempt + 1) * step;

    if (viewport && viewport.width > width + 40 && viewport.height > height + 40) {
      const maxX = viewport.x + viewport.width - width - 20;
      const maxY = viewport.y + viewport.height - height - 20;
      if (x > maxX || y > maxY) {
        const ring = Math.floor(attempt / 4) + 1;
        x = Math.round(viewport.x + 24 + ((attempt * 44) % Math.max(44, viewport.width - width - 48)));
        y = Math.round(viewport.y + 24 + ((ring * 36) % Math.max(36, viewport.height - height - 48)));
      }
    }
  }

  return { x: Math.round(x), y: Math.round(y), width, height };
}

const FRONTMATTER_BLOCK_RE = /^(---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$))([\s\S]*)$/;
const EMPTY_FRONTMATTER_RE = /^(---(\r?\n)---(?:\r?\n|$))([\s\S]*)$/;
const YAML_TITLE_LINE_RE = /^([ \t]*title[ \t]*:).*$/m;

function formatYamlScalar(value: string): string {
  const singleLine = value.replace(/[\r\n]+/g, " ").trim();
  if (!singleLine) return '""';
  const needsQuotes =
    /^[\s"'#&*!|>%@`?,[\]{}-]/.test(singleLine) ||
    /[:#]\s|:\s*$|\s$/.test(singleLine) ||
    /^(?:true|false|null|yes|no|on|off|~|[-+]?\d+(?:\.\d+)?)$/i.test(singleLine);
  if (!needsQuotes) return singleLine;
  const escaped = singleLine.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

function unquoteYamlScalar(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\(["\\])/g, "$1");
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function splitSimpleFrontmatter(rawMarkdown: string): {
  frontmatterBlock: string | null;
  frontmatterBody: string | null;
  frontmatter: Record<string, unknown>;
  body: string;
  eol: "\n" | "\r\n";
} {
  const normalizedBom = rawMarkdown.startsWith("\uFEFF")
    ? rawMarkdown.slice(1)
    : rawMarkdown;
  const eol: "\n" | "\r\n" = normalizedBom.includes("\r\n") ? "\r\n" : "\n";

  const emptyMatch = EMPTY_FRONTMATTER_RE.exec(normalizedBom);
  if (emptyMatch) {
    return {
      frontmatterBlock: emptyMatch[1] ?? null,
      frontmatterBody: "",
      frontmatter: {},
      body: emptyMatch[3] ?? "",
      eol,
    };
  }

  const match = FRONTMATTER_BLOCK_RE.exec(normalizedBom);
  if (!match) {
    return {
      frontmatterBlock: null,
      frontmatterBody: null,
      frontmatter: {},
      body: normalizedBom,
      eol,
    };
  }

  const fmText = match[3] ?? "";
  const frontmatter: Record<string, unknown> = {};
  for (const line of fmText.split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1]!;
    const rawVal = kv[2] ?? "";
    if (!rawVal.trim()) continue;
    frontmatter[key] = unquoteYamlScalar(rawVal);
  }

  return {
    frontmatterBlock: match[1] ?? null,
    frontmatterBody: fmText,
    frontmatter,
    body: match[4] ?? "",
    eol,
  };
}

/**
 * Inverse of `rewriteCardMarkdownMentions`: converts clickable `#note:...` /
 * `#highlight:...` card links back into standard Obsidian `[[path|Label]]`
 * wikilinks while leaving fenced/inline code and ordinary anchor links intact.
 */
export function restoreCardMarkdownMentions(
  markdown: string,
  catalog?: MentionCatalog,
): string {
  if (!markdown) return markdown;
  const segments = markdown.split(
    /(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$|`[^`\n]+`)/gm,
  );
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment.replace(
        /(!?)\[([^\]]+)\]\(#([^)\s]+)\)/g,
        (full, bang: string, rawLabel: string, rawFragment: string) => {
          if (bang === "!") return full;
          const decoded = safeDecodeURIComponent(rawFragment).trim();
          const prefixMatch = /^(note|highlight):(.+)$/i.exec(decoded);
          if (!prefixMatch) return full;

          const resolved = catalog?.[decoded];
          const relPath = resolved?.relPath ?? normalizeContentPath(prefixMatch[2]!);
          if (!relPath) return full;
          const linkPath = stripMarkdownExt(relPath);
          const stem = basenameWithoutExt(relPath);
          const cleanLabel = rawLabel.trim();
          if (!cleanLabel || cleanLabel === linkPath || cleanLabel === stem) {
            return `[[${linkPath}]]`;
          }
          return `[[${linkPath}|${cleanLabel}]]`;
        },
      );
    })
    .join("");
}

/**
 * Reconstructs clean Obsidian-compatible Markdown when a `MentionTarget` has no
 * verbatim `rawMarkdown` (for example, synthetic fixtures in tests).
 */
export function reconstructMentionMarkdown(target: MentionTarget): string {
  if (target.kind === "highlight") {
    const lines: string[] = [];
    const fmLines: string[] = [];
    if (target.source) {
      fmLines.push(`source: ${formatYamlScalar(target.source)}`);
    }
    if (target.color) {
      fmLines.push(`color: ${formatYamlScalar(target.color)}`);
    }
    if (fmLines.length > 0) {
      lines.push("---", ...fmLines, "---", "");
    }
    if (target.quote) {
      const quoted = target.quote
        .split(/\r?\n/)
        .map((line) => `> ${line}`)
        .join("\n");
      lines.push(quoted);
    }
    if (target.content.trim()) {
      if (target.quote) lines.push("");
      lines.push(target.content.trim());
    }
    const text = lines.join("\n").trim();
    return text ? `${text}\n` : "";
  }

  const stem = basenameWithoutExt(target.relPath);
  const parts: string[] = [];
  if (target.title && target.title !== stem) {
    parts.push(`# ${target.title}`);
  }
  if (target.content.trim()) {
    parts.push(target.content.trim());
  }
  const text = parts.join("\n\n").trim();
  return text ? `${text}\n` : "";
}

/**
 * Updates a file-backed Note's raw Markdown after an inline whiteboard edit,
 * preserving original YAML frontmatter (updating `title:` only if present) and
 * restoring rewritten mention chips back to `[[wikilink]]` syntax.
 */
export function updateNoteRawMarkdown(
  target: MentionTarget,
  edit: { content: string; title?: string },
  catalog?: MentionCatalog,
): string {
  const restoredBody = restoreCardMarkdownMentions(edit.content, catalog)
    .replace(/\r\n/g, "\n")
    .trim();
  const nextTitle = edit.title !== undefined ? edit.title.trim() : undefined;

  if (target.rawMarkdown === undefined) {
    const updatedTarget: MentionTarget = {
      ...target,
      title: nextTitle !== undefined && nextTitle.length > 0 ? nextTitle : target.title,
      content: restoredBody,
    };
    return reconstructMentionMarkdown(updatedTarget);
  }

  const split = splitSimpleFrontmatter(target.rawMarkdown);
  const eol = split.eol;
  const normalizedBody = restoredBody.replace(/\n/g, eol);
  const trimmedOrigBody = split.body.trimStart();
  const origHasLeadingH1 = /^#\s+.+(?:\r?\n|$)/.test(trimmedOrigBody);

  if (split.frontmatterBlock !== null && split.frontmatterBody !== null) {
    const hasFmTitle = YAML_TITLE_LINE_RE.test(split.frontmatterBody);
    let nextFmBody = split.frontmatterBody;

    if (hasFmTitle && nextTitle !== undefined) {
      nextFmBody = split.frontmatterBody.replace(
        YAML_TITLE_LINE_RE,
        `$1 ${formatYamlScalar(nextTitle)}`,
      );
    }

    const fmHeader =
      nextFmBody.length > 0
        ? `---${eol}${nextFmBody}${eol}---`
        : `---${eol}---`;

    let finalBody = normalizedBody;
    if (!hasFmTitle) {
      if (origHasLeadingH1) {
        const headingTitle =
          nextTitle !== undefined && nextTitle.length > 0
            ? nextTitle
            : target.title;
        finalBody = normalizedBody
          ? `# ${headingTitle}${eol}${eol}${normalizedBody}`
          : `# ${headingTitle}`;
      } else if (
        nextTitle !== undefined &&
        nextTitle.length > 0 &&
        nextTitle !== target.title
      ) {
        finalBody = normalizedBody
          ? `# ${nextTitle}${eol}${eol}${normalizedBody}`
          : `# ${nextTitle}`;
      }
    }

    return finalBody ? `${fmHeader}${eol}${eol}${finalBody}${eol}` : `${fmHeader}${eol}`;
  }

  let finalBody = normalizedBody;
  if (origHasLeadingH1) {
    const headingTitle =
      nextTitle !== undefined && nextTitle.length > 0 ? nextTitle : target.title;
    finalBody = normalizedBody
      ? `# ${headingTitle}${eol}${eol}${normalizedBody}`
      : `# ${headingTitle}`;
  } else if (
    nextTitle !== undefined &&
    nextTitle.length > 0 &&
    nextTitle !== target.title
  ) {
    finalBody = normalizedBody
      ? `# ${nextTitle}${eol}${eol}${normalizedBody}`
      : `# ${nextTitle}`;
  }

  return finalBody ? `${finalBody}${eol}` : "";
}

/**
 * Updates a file-backed Highlight's raw Markdown after an inline whiteboard note
 * edit, preserving original YAML frontmatter and blockquote quote lines verbatim
 * while restoring rewritten mention chips back to `[[wikilink]]` syntax.
 */
export function updateHighlightRawMarkdown(
  target: MentionTarget,
  noteMarkdown: string,
  catalog?: MentionCatalog,
): string {
  const restoredNote = restoreCardMarkdownMentions(noteMarkdown, catalog)
    .replace(/\r\n/g, "\n")
    .trim();

  if (target.rawMarkdown === undefined) {
    return reconstructMentionMarkdown({ ...target, content: restoredNote });
  }

  const split = splitSimpleFrontmatter(target.rawMarkdown);
  const eol = split.eol;
  const lines = split.body.replace(/\r\n/g, "\n").trimStart().split("\n");
  let cursor = 0;
  while (cursor < lines.length && lines[cursor]!.trim() === "") {
    cursor++;
  }

  let quoteBlock = "";
  if (cursor < lines.length && /^\s*>/.test(lines[cursor]!)) {
    const rawQuoteLines: string[] = [];
    while (cursor < lines.length && /^\s*>/.test(lines[cursor]!)) {
      rawQuoteLines.push(lines[cursor]!);
      cursor++;
    }
    quoteBlock = rawQuoteLines.join(eol);
  } else {
    const hasFmQuote =
      typeof split.frontmatter.quote === "string" &&
      split.frontmatter.quote.trim().length > 0;
    if (!hasFmQuote) {
      const rest = lines.slice(cursor).join("\n").trim();
      if (rest) {
        const splitIdx = rest.indexOf("\n\n");
        const rawQuote = splitIdx !== -1 ? rest.slice(0, splitIdx).trim() : rest;
        quoteBlock = rawQuote.replace(/\n/g, eol);
      }
    }
  }

  const sections: string[] = [];
  if (split.frontmatterBlock !== null) {
    sections.push(
      split.frontmatterBlock.trimEnd().replace(/\r?\n---$/, `${eol}---`),
    );
  }
  if (quoteBlock) {
    sections.push(quoteBlock);
  }
  if (restoredNote) {
    sections.push(restoredNote.replace(/\n/g, eol));
  }

  if (sections.length === 0) return "";
  return `${sections.join(`${eol}${eol}`)}${eol}`;
}

/**
 * Re-parses any targets in `catalog` that have client-side raw Markdown edits
 * (`fileOverrides` keyed by normalized `relPath`), without requiring Node fs/gray-matter.
 */
export function applyFileOverridesToCatalog(
  catalog: MentionCatalog | undefined,
  fileOverrides: Readonly<Record<string, string>> | undefined,
): MentionCatalog | undefined {
  if (!catalog || !fileOverrides) return catalog;
  const overrideKeys = Object.keys(fileOverrides);
  if (overrideKeys.length === 0) return catalog;

  let changed = false;
  const next: MentionCatalog = {};
  for (const [key, target] of Object.entries(catalog)) {
    const overrideRaw = fileOverrides[target.relPath];
    if (overrideRaw === undefined) {
      next[key] = target;
      continue;
    }
    changed = true;
    const { frontmatter, body } = splitSimpleFrontmatter(overrideRaw);
    const reparsed =
      target.kind === "highlight"
        ? parseHighlightMarkdown(body, frontmatter, target.relPath, overrideRaw)
        : parseNoteMarkdown(body, frontmatter, target.relPath, overrideRaw);
    next[key] = {
      ...reparsed,
      ...(reparsed.id ? {} : target.id ? { id: target.id } : {}),
      ...(reparsed.source ? {} : target.source ? { source: target.source } : {}),
    };
  }

  return changed ? next : catalog;
}

