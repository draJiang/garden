import {
  DEFAULT_HIGHLIGHT_COLOR,
  highlightColorOf,
  isHighlightColor,
  type HighlightColor,
} from "./highlight-color.ts";
import {
  buildMentionKey,
  reconstructMentionMarkdown,
} from "./mentions.ts";
import type { MentionCatalog, MentionTarget } from "./types.ts";
import type { StorageLike } from "./whiteboard-storage.ts";

export interface ArticleTextAnchor {
  startOffset: number;
  endOffset: number;
  exact: string;
  prefix: string;
  suffix: string;
}

export interface ArticleHighlight extends ArticleTextAnchor {
  id: string;
  color: HighlightColor;
  note: string;
  createdAt: number;
}

export interface HighlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export type SelectionDirection = "forward" | "backward";

export interface ProjectedSelectionRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  direction: SelectionDirection;
}

export interface BoundsRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const ARTICLE_CONTEXT_CHARS = 64;
export const ARTICLE_HIGHLIGHTS_STORAGE_PREFIX = "garden:highlights:v1:";
const ARTICLE_HIGHLIGHTS_STORAGE_VERSION = 1;

interface StoredArticleHighlightsRecord {
  version: 1;
  highlights: ArticleHighlight[];
  updatedAt: number;
}

export interface SaveArticleHighlightsOptions {
  storage?: StorageLike | null;
  sourceId?: string;
  now?: number;
}

export interface ClearArticleHighlightsOptions {
  storage?: StorageLike | null;
  sourceId?: string;
}

type StorageChangeListener = (sourceId?: string) => void;

const localListeners = new Map<string, Set<StorageChangeListener>>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function compactSingleLine(value: string, maxChars = 60): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  const chars = Array.from(cleaned);
  if (chars.length <= maxChars) return cleaned;
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join("").trimEnd()}…`;
}

export function normalizeArticleHighlightSlug(postSlug?: string): string {
  const raw = (postSlug ?? "").trim();
  if (!raw) return "about";
  const sanitized = raw
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return sanitized || "about";
}

export function createArticleHighlightId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ah-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `ah-${Math.random().toString(36).slice(2, 10)}`;
}

/** Slice a context window without splitting a UTF-16 surrogate pair at the outer boundary. */
export function sliceContextPrefix(
  full: string,
  startOffset: number,
  maxUnits = ARTICLE_CONTEXT_CHARS,
): string {
  let start = Math.max(0, startOffset - maxUnits);
  if (
    start > 0 &&
    start < startOffset &&
    isLowSurrogate(full.charCodeAt(start)) &&
    isHighSurrogate(full.charCodeAt(start - 1))
  ) {
    start -= 1;
  }
  return full.slice(start, startOffset);
}

export function sliceContextSuffix(
  full: string,
  endOffset: number,
  maxUnits = ARTICLE_CONTEXT_CHARS,
): string {
  let end = Math.min(full.length, endOffset + maxUnits);
  if (
    end > endOffset &&
    end < full.length &&
    isHighSurrogate(full.charCodeAt(end - 1)) &&
    isLowSurrogate(full.charCodeAt(end))
  ) {
    end += 1;
  }
  return full.slice(endOffset, end);
}

/**
 * Where a saved anchor sits in `full` now. The offsets win when they still spell `exact`.
 * Otherwise only a single unambiguous match is accepted; ambiguity returns undefined.
 */
export function resolveArticleAnchor(
  full: string,
  anchor: {
    startOffset: number;
    endOffset: number;
    exact: string;
    prefix?: string;
    suffix?: string;
  },
): { start: number; end: number } | undefined {
  const { startOffset, endOffset, exact } = anchor;
  if (!exact) return undefined;
  if (full.slice(startOffset, endOffset) === exact) {
    return { start: startOffset, end: endOffset };
  }
  const prefix = anchor.prefix ?? "";
  const suffix = anchor.suffix ?? "";
  const context = `${prefix}${exact}${suffix}`;
  const unique = (needle: string, shift: number) => {
    const first = full.indexOf(needle);
    if (first < 0 || full.indexOf(needle, first + 1) >= 0) return undefined;
    const start = first + shift;
    return { start, end: start + exact.length };
  };
  if (context !== exact) {
    const found = unique(context, prefix.length);
    if (found) return found;
  }
  return unique(exact, 0);
}

/**
 * Filter sub-1px / out-of-bounds rectangles and deduplicate identical or
 * weakly contained boxes while preserving original reading order.
 */
export function dedupeHighlightRects(
  rects: Iterable<DOMRectReadOnly>,
  bounds?: { width: number; height: number },
): HighlightRect[] {
  const hasBounds = Boolean(bounds && bounds.width > 0 && bounds.height > 0);
  const items: HighlightRect[] = [];
  for (const rect of rects) {
    if (rect.width < 1 || rect.height < 1) continue;
    if (
      hasBounds &&
      (rect.right < 0 ||
        rect.bottom < 0 ||
        rect.left > bounds!.width ||
        rect.top > bounds!.height)
    ) {
      continue;
    }
    items.push({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    });
  }
  if (items.length <= 1) return items;

  const order = items.map((_, index) => index);
  order.sort((ia, ib) => {
    const a = items[ia]!;
    const b = items[ib]!;
    if (a.top !== b.top) return a.top - b.top;
    if (a.bottom !== b.bottom) return b.bottom - a.bottom;
    if (a.left !== b.left) return a.left - b.left;
    if (a.right !== b.right) return b.right - a.right;
    return ia - ib;
  });

  const dropped = new Uint8Array(items.length);
  let active: HighlightRect[] = [];
  let expired = 0;

  for (const index of order) {
    const cur = items[index]!;
    let contained = false;
    for (let i = active.length - 1; i >= 0; i--) {
      const candidate = active[i]!;
      if (candidate.bottom < cur.top) {
        expired++;
        continue;
      }
      if (
        candidate.left <= cur.left &&
        candidate.top <= cur.top &&
        candidate.right >= cur.right &&
        candidate.bottom >= cur.bottom
      ) {
        contained = true;
        break;
      }
    }
    if (expired > 16 && expired * 2 >= active.length) {
      active = active.filter((rect) => rect.bottom >= cur.top);
      expired = 0;
    }
    if (contained) {
      dropped[index] = 1;
    } else {
      active.push(cur);
    }
  }

  const kept: HighlightRect[] = [];
  for (let i = 0; i < items.length; i++) {
    if (!dropped[i]) kept.push(items[i]!);
  }
  return kept;
}

/** Whether a client point lies inside any rectangle. */
export function pointInRects(
  rects: readonly Pick<HighlightRect, "left" | "right" | "top" | "bottom">[],
  x: number,
  y: number,
): boolean {
  return rects.some(
    (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
  );
}

export function placeSelectionToolbar(input: {
  selection: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    direction?: SelectionDirection;
  };
  width: number;
  height: number;
  bounds: BoundsRect;
  screen: { width: number; height: number };
}): { left: number; top: number } | undefined {
  const { selection, width, height, bounds, screen } = input;
  const leftEdge = Math.max(8, bounds.left + 4);
  const rightEdge = Math.min(screen.width - 8, bounds.right - 4);
  const topEdge = Math.max(8, bounds.top + 4);
  const bottomEdge = Math.min(screen.height - 8, bounds.bottom - 4);
  const visible =
    selection.bottom > Math.max(8, bounds.top) &&
    selection.top < Math.min(screen.height - 8, bounds.bottom) &&
    rightEdge - leftEdge >= width &&
    bottomEdge - topEdge >= height;
  if (!visible) return undefined;
  const direction = selection.direction ?? "forward";
  const above = selection.top - height - 8;
  const below = selection.bottom + 8;
  const preferredLeft =
    direction === "backward" ? selection.left : selection.right - width;
  const preferredTop =
    direction === "backward"
      ? above >= topEdge
        ? above
        : below
      : below + height > bottomEdge
        ? above
        : below;
  return {
    left: Math.max(leftEdge, Math.min(preferredLeft, rightEdge - width)),
    top: Math.max(topEdge, Math.min(preferredTop, bottomEdge - height)),
  };
}

/** Prefer the note popover under the whole highlight; flip above when near the bottom. */
export function placeHighlightPopover(
  rects: readonly Pick<HighlightRect, "left" | "right" | "top" | "bottom">[],
  popupSize: { width: number; height: number },
  bounds: BoundsRect,
  screen: { width: number; height: number },
): { left: number; top: number; placement: "above" | "below" } {
  const gap = 8;
  const leftEdge = Math.max(8, bounds.left + 4);
  const rightEdge = Math.min(screen.width - 8, bounds.right - 4);
  const topEdge = Math.max(8, bounds.top + 4);
  const bottomEdge = Math.min(screen.height - 8, bounds.bottom - 4);
  const ordered = rects.slice().sort((a, b) => a.top - b.top || a.left - b.left);
  const first = ordered[0]!;
  const highlightTop = first.top;
  const highlightBottom = Math.max(...rects.map((rect) => rect.bottom));
  const left = Math.max(
    leftEdge,
    Math.min(first.left, Math.max(leftEdge, rightEdge - popupSize.width)),
  );
  const spaceBelow = bottomEdge - highlightBottom - gap;
  const spaceAbove = highlightTop - topEdge - gap;
  const below = highlightBottom + gap;
  const above = highlightTop - popupSize.height - gap;
  if (spaceBelow >= popupSize.height) {
    return { left, top: below, placement: "below" };
  }
  if (spaceAbove >= popupSize.height) {
    return { left, top: above, placement: "above" };
  }
  if (spaceAbove > spaceBelow) {
    return { left, top: Math.max(topEdge, above), placement: "above" };
  }
  return {
    left,
    top: Math.max(
      topEdge,
      Math.min(below, Math.max(topEdge, bottomEdge - popupSize.height)),
    ),
    placement: "below",
  };
}

/** Full text of the article container, in the order `Range.toString()` reads it. */
export function articleRootText(root: Node): string {
  const range = document.createRange();
  range.selectNodeContents(root);
  return range.toString();
}

function textOffset(root: Node, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

/** Anchor for the current selection when it lies fully inside `root`; otherwise undefined. */
export function anchorFromArticleRange(
  root: HTMLElement,
  range: Range,
): ArticleTextAnchor | undefined {
  if (
    range.collapsed ||
    !root.contains(range.startContainer) ||
    !root.contains(range.endContainer)
  ) {
    return undefined;
  }
  const startOffset = textOffset(root, range.startContainer, range.startOffset);
  const endOffset = textOffset(root, range.endContainer, range.endOffset);
  if (!(startOffset < endOffset)) return undefined;
  const full = articleRootText(root);
  const exact = full.slice(startOffset, endOffset);
  if (!exact.trim()) return undefined;
  return {
    startOffset,
    endOffset,
    exact,
    prefix: sliceContextPrefix(full, startOffset),
    suffix: sliceContextSuffix(full, endOffset),
  };
}

function pointAt(
  root: Node,
  offset: number,
  end: boolean,
): { node: Node; offset: number } | undefined {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let last: Text | undefined;
  for (
    let node = walker.nextNode() as Text | null;
    node;
    node = walker.nextNode() as Text | null
  ) {
    const length = node.data.length;
    if (
      end
        ? offset <= seen + length && offset > seen
        : offset < seen + length
    ) {
      return { node, offset: offset - seen };
    }
    seen += length;
    last = node;
  }
  return last && offset === seen ? { node: last, offset: last.data.length } : undefined;
}

/** DOM range for offsets into the article text. */
export function rangeFromArticleOffsets(
  root: Node,
  start: number,
  end: number,
): Range | undefined {
  if (!(start < end)) return undefined;
  const from = pointAt(root, start, false);
  const to = pointAt(root, end, true);
  if (!from || !to) return undefined;
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  return range;
}

/**
 * Collect leaf text-node client rects for `[start, end)` so inline wrappers
 * (`<strong>`, `<em>`, `<code>`, etc.) never emit double-tinted block boxes.
 */
export function clientRectsForOffsets(
  root: Node,
  start: number,
  end: number,
): HighlightRect[] {
  if (!(start < end)) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const rects: DOMRectReadOnly[] = [];
  let seen = 0;
  for (
    let node = walker.nextNode() as Text | null;
    node;
    node = walker.nextNode() as Text | null
  ) {
    const length = node.data.length;
    const nodeStart = seen;
    const nodeEnd = seen + length;
    seen = nodeEnd;
    if (nodeEnd <= start) continue;
    if (nodeStart >= end) break;
    const sliceStart = Math.max(0, start - nodeStart);
    const sliceEnd = Math.min(length, end - nodeStart);
    if (sliceStart >= sliceEnd) continue;
    const subRange = document.createRange();
    subRange.setStart(node, sliceStart);
    subRange.setEnd(node, sliceEnd);
    for (const rect of subRange.getClientRects()) {
      rects.push(rect);
    }
  }
  return dedupeHighlightRects(rects);
}

/** Client rectangles for each highlight that can still be located inside `root`. */
export function highlightRectsMap(
  root: HTMLElement,
  highlights: readonly ArticleHighlight[],
): Map<string, HighlightRect[]> {
  const result = new Map<string, HighlightRect[]>();
  if (highlights.length === 0) return result;
  const full = articleRootText(root);
  for (const highlight of highlights) {
    const found = resolveArticleAnchor(full, highlight);
    if (!found) continue;
    const rects = clientRectsForOffsets(root, found.start, found.end);
    if (rects.length > 0) {
      result.set(highlight.id, rects);
    }
  }
  return result;
}

/** Deduplicated non-empty client rects for a live selection range. */
export function visibleRangeRects(range: Range): HighlightRect[] {
  return dedupeHighlightRects(range.getClientRects());
}

export function buildArticleHighlightRelPath(
  postSlug: string | undefined,
  highlightId: string,
): string {
  const safeSlug = normalizeArticleHighlightSlug(postSlug);
  const safeId = highlightId.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "highlight";
  return `highlights/${safeSlug}/${safeId}.md`;
}

export function articleHighlightToMentionTarget(
  highlight: ArticleHighlight,
  postSlug: string | undefined,
  postTitle: string,
): MentionTarget {
  const relPath = buildArticleHighlightRelPath(postSlug, highlight.id);
  const source = postTitle.trim() || normalizeArticleHighlightSlug(postSlug);
  const firstLine =
    highlight.exact.split(/\r?\n/).find((line) => line.trim().length > 0) ??
    highlight.exact;
  const targetWithoutRaw: MentionTarget = {
    key: buildMentionKey("highlight", relPath),
    kind: "highlight",
    relPath,
    id: highlight.id,
    title: source,
    label: compactSingleLine(firstLine, 60) || "Highlight",
    source,
    quote: highlight.exact,
    content: highlight.note,
    color: highlightColorOf(highlight.color),
  };
  return {
    ...targetWithoutRaw,
    rawMarkdown: reconstructMentionMarkdown(targetWithoutRaw),
  };
}

export function mergeArticleHighlightsIntoMentions(
  baseMentions: MentionCatalog | undefined,
  highlights: readonly ArticleHighlight[],
  postSlug: string | undefined,
  postTitle: string,
): MentionCatalog {
  const merged: MentionCatalog = baseMentions ? { ...baseMentions } : {};
  for (const highlight of highlights) {
    const target = articleHighlightToMentionTarget(highlight, postSlug, postTitle);
    merged[target.key] = target;
  }
  return merged;
}

export function getArticleHighlightsStorageKey(postSlug?: string): string {
  return `${ARTICLE_HIGHLIGHTS_STORAGE_PREFIX}${normalizeArticleHighlightSlug(postSlug)}`;
}

function getBrowserLocalStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function notifyLocalListeners(key: string, sourceId?: string) {
  const listeners = localListeners.get(key);
  if (!listeners) return;
  for (const listener of listeners) {
    listener(sourceId);
  }
}

function isValidArticleHighlight(value: unknown): value is ArticleHighlight {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.id === "string" &&
    value.id.trim().length > 0 &&
    typeof value.startOffset === "number" &&
    Number.isFinite(value.startOffset) &&
    typeof value.endOffset === "number" &&
    Number.isFinite(value.endOffset) &&
    value.startOffset >= 0 &&
    value.startOffset < value.endOffset &&
    typeof value.exact === "string" &&
    value.exact.trim().length > 0 &&
    typeof value.prefix === "string" &&
    typeof value.suffix === "string" &&
    isHighlightColor(value.color) &&
    typeof value.note === "string" &&
    typeof value.createdAt === "number" &&
    Number.isFinite(value.createdAt)
  );
}

export function parseStoredArticleHighlights(
  raw: string | null,
): ArticleHighlight[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    if (parsed.version !== ARTICLE_HIGHLIGHTS_STORAGE_VERSION) return null;
    if (!Array.isArray(parsed.highlights)) return null;
    const seen = new Set<string>();
    const highlights: ArticleHighlight[] = [];
    for (const item of parsed.highlights) {
      if (!isValidArticleHighlight(item)) return null;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      highlights.push({
        id: item.id,
        startOffset: item.startOffset,
        endOffset: item.endOffset,
        exact: item.exact,
        prefix: item.prefix,
        suffix: item.suffix,
        color: item.color ?? DEFAULT_HIGHLIGHT_COLOR,
        note: item.note,
        createdAt: item.createdAt,
      });
    }
    return highlights;
  } catch {
    return null;
  }
}

export function loadStoredArticleHighlights(
  postSlug?: string,
  storage?: StorageLike | null,
): ArticleHighlight[] {
  const target = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!target) return [];
  try {
    const raw = target.getItem(getArticleHighlightsStorageKey(postSlug));
    return parseStoredArticleHighlights(raw) ?? [];
  } catch {
    return [];
  }
}

export function saveStoredArticleHighlights(
  postSlug: string | undefined,
  highlights: readonly ArticleHighlight[],
  options?: SaveArticleHighlightsOptions,
): boolean {
  if (highlights.length === 0) {
    return clearStoredArticleHighlights(postSlug, {
      storage: options?.storage,
      sourceId: options?.sourceId,
    });
  }

  const target =
    options?.storage === undefined
      ? getBrowserLocalStorage()
      : options.storage;
  if (!target) return false;

  const key = getArticleHighlightsStorageKey(postSlug);
  const record: StoredArticleHighlightsRecord = {
    version: ARTICLE_HIGHLIGHTS_STORAGE_VERSION,
    highlights: [...highlights],
    updatedAt: options?.now ?? Date.now(),
  };

  try {
    target.setItem(key, JSON.stringify(record));
  } catch {
    return false;
  }

  if (options?.storage === undefined) {
    notifyLocalListeners(key, options?.sourceId);
  }
  return true;
}

export function clearStoredArticleHighlights(
  postSlug?: string,
  options?: ClearArticleHighlightsOptions,
): boolean {
  const target =
    options?.storage === undefined
      ? getBrowserLocalStorage()
      : options.storage;
  if (!target) return false;

  const key = getArticleHighlightsStorageKey(postSlug);
  try {
    target.removeItem(key);
  } catch {
    return false;
  }

  if (options?.storage === undefined) {
    notifyLocalListeners(key, options?.sourceId);
  }
  return true;
}

export function subscribeArticleHighlightsStorage(
  postSlug: string | undefined,
  listener: StorageChangeListener,
): () => void {
  const key = getArticleHighlightsStorageKey(postSlug);
  let set = localListeners.get(key);
  if (!set) {
    set = new Set();
    localListeners.set(key, set);
  }
  set.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      listener(undefined);
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    const current = localListeners.get(key);
    if (current) {
      current.delete(listener);
      if (current.size === 0) {
        localListeners.delete(key);
      }
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}
