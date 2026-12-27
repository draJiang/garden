import type {
  BoardEdit,
  BoardScene,
  Card,
  CardColor,
  Edge,
  Frame,
  Group,
  LinkArrow,
  Side,
} from "@quipu/ui";
import {
  normalizeContentPath,
  resolveFilePathToMentionTarget,
  rewriteCardMarkdownMentions,
  stripMarkdownExt,
} from "./mentions.ts";
import type {
  JsonCanvasDocument,
  JsonCanvasEdge,
  JsonCanvasNode,
  MentionCatalog,
  MentionTarget,
  MentionTargetKind,
} from "./types";

export type CanvasCardMeta =
  | {
      canvasType: "file";
      file: string;
      subpath?: string;
      targetKind?: MentionTargetKind;
      targetKey?: string;
      targetId?: string;
    }
  | { canvasType: "link"; url: string };

const PRESET_COLOR_MAP: Record<string, CardColor> = {
  "1": "rose", // Red
  "2": "amber", // Orange
  "3": "amber", // Yellow
  "4": "green", // Green
  "5": "blue", // Cyan
  "6": "rose", // Purple
};

const NAMED_COLOR_ALIASES: Record<string, CardColor> = {
  yellow: "amber",
  orange: "amber",
  red: "rose",
  pink: "rose",
  purple: "rose",
  cyan: "blue",
};

/** Quipu JSON Canvas 1.0 preset mapping for user-selected colors (default omits color). */
const CARD_COLOR_TO_CANVAS_PRESET: Record<Exclude<CardColor, "default">, string> = {
  rose: "1",
  amber: "3",
  green: "4",
  blue: "5",
};

const DIRECT_CARD_COLORS = new Set<CardColor>([
  "default",
  "blue",
  "green",
  "amber",
  "rose",
]);

const VALID_SIDES = new Set<Side>(["top", "right", "bottom", "left"]);
const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|svg)(?:[?#].*)?$/i;
const CARD_MIN_SIZE = 40;
const CARD_MAX_SIZE = 10_000;
const GROUP_FRAME_MIN = 40;
const GROUP_FRAME_MAX = 100_000;
const LINK_LABEL_LIMIT = 200;
const GROUP_NAME_LIMIT = 80;

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function mapHexToCardColor(hex: string): CardColor | undefined {
  const rgb = parseHexRgb(hex);
  if (!rgb) return undefined;
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.08) return "default";

  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  hue = (hue * 60 + 360) % 360;

  if (hue >= 22 && hue < 75) return "amber";
  if (hue >= 75 && hue < 165) return "green";
  if (hue >= 165 && hue < 260) return "blue";
  return "rose";
}

export function mapCanvasColorToCardColor(
  color?: string,
): CardColor | undefined {
  if (typeof color !== "string") return undefined;
  const trimmed = color.trim();
  if (!trimmed) return undefined;
  if (trimmed in PRESET_COLOR_MAP) return PRESET_COLOR_MAP[trimmed];
  const lower = trimmed.toLowerCase();
  if (DIRECT_CARD_COLORS.has(lower as CardColor)) {
    return lower as CardColor;
  }
  if (lower in NAMED_COLOR_ALIASES) {
    return NAMED_COLOR_ALIASES[lower];
  }
  if (trimmed.startsWith("#")) return mapHexToCardColor(trimmed);
  return undefined;
}

export function mapCardColorToCanvasPreset(
  color?: CardColor,
): string | undefined {
  if (!color || color === "default") return undefined;
  return CARD_COLOR_TO_CANVAS_PRESET[color];
}

function applyCanvasColor<T extends { color?: string }>(
  item: T,
  color: CardColor,
): T {
  const preset = mapCardColorToCanvasPreset(color);
  if (!preset) {
    if (item.color === undefined) return item;
    const next = { ...item };
    delete next.color;
    return next;
  }
  if (item.color === preset) return item;
  return { ...item, color: preset };
}

function cleanSingleLine(value: string, limit: number): string {
  return Array.from(value.replace(/[\u0000-\u001F\u007F]/g, "").trim())
    .slice(0, limit)
    .join("");
}

function isValidSide(value: unknown): value is Side {
  return typeof value === "string" && VALID_SIDES.has(value as Side);
}

function inferSides(
  from: Pick<Frame, "x" | "y" | "width" | "height">,
  to: Pick<Frame, "x" | "y" | "width" | "height">,
): { fromSide: Side; toSide: Side } {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { fromSide: "right", toSide: "left" }
      : { fromSide: "left", toSide: "right" };
  }
  return dy >= 0
    ? { fromSide: "bottom", toSide: "top" }
    : { fromSide: "top", toSide: "bottom" };
}

function mapEdgeArrow(
  fromEnd?: "none" | "arrow",
  toEnd?: "none" | "arrow",
): Edge["arrow"] {
  // Per JSON Canvas 1.0 spec: fromEnd defaults to "none", toEnd defaults to "arrow".
  const hasFrom = fromEnd === "arrow";
  const hasTo = toEnd !== "none";
  if (hasFrom && hasTo) return "both";
  if (hasFrom) return "source";
  if (hasTo) return "target";
  return "none";
}

function applyCanvasArrow(edge: JsonCanvasEdge, arrow: LinkArrow): JsonCanvasEdge {
  const next: JsonCanvasEdge = { ...edge };
  if (arrow === "source" || arrow === "both") {
    next.fromEnd = "arrow";
  } else {
    delete next.fromEnd;
  }
  if (arrow === "source" || arrow === "none") {
    next.toEnd = "none";
  } else if (arrow === "both") {
    next.toEnd = "arrow";
  } else {
    delete next.toEnd;
  }
  return next;
}

function isDisplayableImageFile(file: string): boolean {
  if (!IMAGE_EXT_RE.test(file)) return false;
  return (
    file.startsWith("/") ||
    file.startsWith("https://") ||
    file.startsWith("http://")
  );
}

function formatLinkTitle(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "") || url;
  } catch {
    return url;
  }
}

function hasValidGeometry(node: JsonCanvasNode): boolean {
  return (
    typeof node.id === "string" &&
    node.id.length > 0 &&
    Number.isFinite(node.x) &&
    Number.isFinite(node.y) &&
    Number.isFinite(node.width) &&
    Number.isFinite(node.height) &&
    node.width > 0 &&
    node.height > 0
  );
}

export function isCanvasCardMeta(data: unknown): data is CanvasCardMeta {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Record<string, unknown>;
  if (candidate.canvasType === "file") {
    return typeof candidate.file === "string";
  }
  if (candidate.canvasType === "link") {
    return typeof candidate.url === "string";
  }
  return false;
}

/**
 * Converts a resolved `MentionTarget` (Note or Highlight) into a `@quipu/ui` `Card`
 * with lossless `CanvasCardMeta` so it exports back to JSON Canvas as a `file` node.
 */
export function mentionTargetToCard(
  target: MentionTarget,
  frame: Frame & { file?: string; subpath?: string },
  mentionCatalog?: MentionCatalog,
): Card {
  const file = frame.file ?? target.relPath;
  const color = frame.color ?? mapCanvasColorToCardColor(target.color);
  const meta: CanvasCardMeta = {
    canvasType: "file",
    file,
    ...(frame.subpath ? { subpath: frame.subpath } : {}),
    targetKind: target.kind,
    targetKey: target.key,
    ...(target.id ? { targetId: target.id } : {}),
  };
  const base: Frame = {
    id: frame.id,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    ...(color ? { color } : {}),
  };

  if (target.kind === "highlight") {
    const noteContent = target.content
      ? rewriteCardMarkdownMentions(target.content, mentionCatalog)
      : undefined;
    return {
      ...base,
      kind: "highlight",
      title: target.source || target.title,
      ...(target.quote ? { quote: target.quote } : {}),
      ...(noteContent ? { content: noteContent } : {}),
      data: meta,
    };
  }

  return {
    ...base,
    kind: "note",
    title: target.title,
    content: rewriteCardMarkdownMentions(target.content, mentionCatalog),
    data: meta,
  };
}

export function createMentionCardId(
  target: MentionTarget,
  existingIds: ReadonlySet<string>,
): string {
  const slugBase = target.relPath
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const base = `${target.kind}-${slugBase || "card"}`;
  if (!existingIds.has(base)) return base;
  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix++;
  }
  return `${base}-${suffix}`;
}

export function findCardIdsForMention(
  scene: BoardScene,
  target: MentionTarget,
): string[] {
  const targetPathNoExt = stripMarkdownExt(
    normalizeContentPath(target.relPath).toLowerCase(),
  );
  const matches: string[] = [];
  const seen = new Set<string>();

  for (const card of scene.cards) {
    let matched = false;
    if (isCanvasCardMeta(card.data) && card.data.canvasType === "file") {
      if (card.data.targetKey && card.data.targetKey === target.key) {
        matched = true;
      } else if (
        target.id &&
        card.data.targetId &&
        card.data.targetId === target.id
      ) {
        matched = true;
      } else {
        const cardPathNoExt = stripMarkdownExt(
          normalizeContentPath(card.data.file).toLowerCase(),
        );
        if (cardPathNoExt && cardPathNoExt === targetPathNoExt) {
          matched = true;
        }
      }
    }
    if (!matched && target.id && card.id === target.id) {
      matched = true;
    }
    if (matched && !seen.has(card.id)) {
      seen.add(card.id);
      matches.push(card.id);
    }
  }
  return matches;
}

export function findCardIdForMention(
  scene: BoardScene,
  target: MentionTarget,
): string | null {
  return findCardIdsForMention(scene, target)[0] ?? null;
}

function sameFileMeta(a: unknown, b: unknown): boolean {
  if (!isCanvasCardMeta(a) || !isCanvasCardMeta(b)) return false;
  if (a.canvasType !== "file" || b.canvasType !== "file") return false;
  return (
    a.file === b.file &&
    a.subpath === b.subpath &&
    a.targetKind === b.targetKind &&
    a.targetKey === b.targetKey &&
    a.targetId === b.targetId
  );
}

/**
 * Re-projects file-backed cards against an updated `MentionCatalog` without
 * altering board geometry or disturbing unaffected card references.
 */
export function reconcileBoardSceneWithMentions(
  scene: BoardScene,
  canvas: JsonCanvasDocument,
  mentions?: MentionCatalog,
): BoardScene {
  if (!mentions || scene.cards.length === 0) return scene;
  const nodesById = new Map<string, JsonCanvasNode>();
  for (const node of canvas.nodes) {
    nodesById.set(node.id, node);
  }

  let changed = false;
  const cards = scene.cards.map((card) => {
    const node = nodesById.get(card.id);
    if (!node || node.type !== "file" || typeof node.file !== "string") {
      return card;
    }
    const resolved = resolveFilePathToMentionTarget(node.file, mentions);
    if (!resolved) return card;

    const subpath =
      typeof node.subpath === "string" && node.subpath.length > 0
        ? node.subpath
        : undefined;
    const projected = mentionTargetToCard(
      resolved,
      {
        id: card.id,
        x: card.x,
        y: card.y,
        width: card.width,
        height: card.height,
        color: card.color ?? mapCanvasColorToCardColor(node.color),
        file: node.file,
        subpath,
      },
      mentions,
    );

    if (
      card.kind === projected.kind &&
      card.title === projected.title &&
      card.quote === projected.quote &&
      card.content === projected.content &&
      card.color === projected.color &&
      sameFileMeta(card.data, projected.data)
    ) {
      return card;
    }

    changed = true;
    return projected;
  });

  return changed ? { ...scene, cards } : scene;
}

/**
 * Projects a standard JSON Canvas 1.0 document into `@quipu/ui`'s `BoardScene`.
 * Keep the original `JsonCanvasDocument` alongside the scene so visitor edits
 * can be patched losslessly via `applyBoardEditToCanvas`.
 */
export function canvasToBoardScene(
  canvas: JsonCanvasDocument,
  mentionCatalog?: MentionCatalog,
): BoardScene {
  const cards: Card[] = [];
  const rawGroups: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    color?: CardColor;
  }> = [];
  const seenIds = new Set<string>();
  const framesById = new Map<string, Frame>();

  for (const node of canvas.nodes) {
    if (!hasValidGeometry(node) || seenIds.has(node.id)) continue;
    seenIds.add(node.id);
    const color = mapCanvasColorToCardColor(node.color);
    const baseFrame: Frame = {
      id: node.id,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      ...(color ? { color } : {}),
    };
    framesById.set(node.id, baseFrame);

    if (node.type === "group") {
      rawGroups.push({
        ...baseFrame,
        name: typeof node.label === "string" ? node.label : "",
      });
      continue;
    }

    if (node.type === "file") {
      const file = typeof node.file === "string" ? node.file : "";
      const subpath =
        typeof node.subpath === "string" && node.subpath.length > 0
          ? node.subpath
          : undefined;
      if (isDisplayableImageFile(file)) {
        const alt = file.split("/").pop() || file;
        cards.push({
          ...baseFrame,
          kind: "image",
          image: file,
          alt,
        });
      } else {
        const resolved = resolveFilePathToMentionTarget(file, mentionCatalog);
        if (resolved) {
          cards.push(
            mentionTargetToCard(
              resolved,
              { ...baseFrame, file, subpath },
              mentionCatalog,
            ),
          );
        } else {
          const meta: CanvasCardMeta = {
            canvasType: "file",
            file,
            ...(subpath ? { subpath } : {}),
          };
          cards.push({
            ...baseFrame,
            kind: "custom",
            title: file || "File",
            data: meta,
          });
        }
      }
      continue;
    }

    if (node.type === "link") {
      const url = typeof node.url === "string" ? node.url : "";
      const meta: CanvasCardMeta = { canvasType: "link", url };
      cards.push({
        ...baseFrame,
        kind: "custom",
        title: formatLinkTitle(url) || "Link",
        data: meta,
      });
      continue;
    }

    // Standard JSON Canvas `text` nodes map directly to `@quipu/ui` `kind: "text"`,
    // matching Quipu desktop and newly created T-tool text cards (no title bar;
    // transparent fill with border when default-colored, tinted fill when colored).
    cards.push({
      ...baseFrame,
      kind: "text",
      content: typeof node.text === "string" ? node.text : "",
    });
  }

  const groups: Group[] = rawGroups.map((group) => {
    const nodeIds = cards
      .filter((card) => {
        const cx = card.x + card.width / 2;
        const cy = card.y + card.height / 2;
        return (
          cx >= group.x &&
          cx <= group.x + group.width &&
          cy >= group.y &&
          cy <= group.y + group.height
        );
      })
      .map((card) => card.id);
    return { ...group, nodeIds };
  });

  const edges: Edge[] = [];
  const seenEdgeIds = new Set<string>();
  const seenEdgeKeys = new Set<string>();

  for (const edge of canvas.edges) {
    if (
      typeof edge.id !== "string" ||
      !edge.id ||
      seenEdgeIds.has(edge.id) ||
      edge.fromNode === edge.toNode
    ) {
      continue;
    }
    const fromFrame = framesById.get(edge.fromNode);
    const toFrame = framesById.get(edge.toNode);
    if (!fromFrame || !toFrame) continue;

    const inferred = inferSides(fromFrame, toFrame);
    const sourceSide = isValidSide(edge.fromSide)
      ? edge.fromSide
      : inferred.fromSide;
    const targetSide = isValidSide(edge.toSide)
      ? edge.toSide
      : inferred.toSide;

    const key = `${edge.fromNode}:${sourceSide}->${edge.toNode}:${targetSide}`;
    if (seenEdgeKeys.has(key)) continue;

    seenEdgeIds.add(edge.id);
    seenEdgeKeys.add(key);

    const color = mapCanvasColorToCardColor(edge.color);
    edges.push({
      id: edge.id,
      source: edge.fromNode,
      sourceSide,
      target: edge.toNode,
      targetSide,
      arrow: mapEdgeArrow(edge.fromEnd, edge.toEnd),
      ...(typeof edge.label === "string" && edge.label.length > 0
        ? { label: edge.label }
        : {}),
      ...(color ? { color } : {}),
    });
  }

  return { cards, groups, edges };
}

function roundCanvasCoord(value: number): number {
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

function edgeToJsonCanvasEdge(edge: Edge): JsonCanvasEdge {
  let next: JsonCanvasEdge = {
    id: edge.id,
    fromNode: edge.source,
    fromSide: edge.sourceSide,
    toNode: edge.target,
    toSide: edge.targetSide,
  };
  next = applyCanvasArrow(next, edge.arrow);
  if (edge.label) {
    next.label = edge.label;
  }
  const color = mapCardColorToCanvasPreset(edge.color);
  if (color) {
    next.color = color;
  }
  return next;
}

function removeNodesAndEdges(
  canvas: JsonCanvasDocument,
  removeNodeIds: ReadonlySet<string>,
  removeEdgeIds: ReadonlySet<string>,
): JsonCanvasDocument {
  const nodes = removeNodeIds.size
    ? canvas.nodes.filter((node) => !removeNodeIds.has(node.id))
    : canvas.nodes;
  const surviving = new Set(nodes.map((node) => node.id));
  const edges = canvas.edges.filter(
    (edge) =>
      !removeEdgeIds.has(edge.id) &&
      surviving.has(edge.fromNode) &&
      surviving.has(edge.toNode),
  );
  if (
    nodes.length === canvas.nodes.length &&
    edges.length === canvas.edges.length
  ) {
    return canvas;
  }
  return { ...canvas, nodes, edges };
}

/**
 * Losslessly applies a committed `BoardEdit` directly onto the original
 * JSON Canvas 1.0 document, preserving all untouched nodes, edges, colors,
 * `file`/`link`/`group` metadata, array ordering, and custom extensions.
 */
export function applyBoardEditToCanvas(
  canvas: JsonCanvasDocument,
  edit: BoardEdit,
): JsonCanvasDocument {
  switch (edit.type) {
    case "move": {
      if (!Number.isFinite(edit.x) || !Number.isFinite(edit.y)) return canvas;
      const index = canvas.nodes.findIndex((node) => node.id === edit.id);
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      const nextX = roundCanvasCoord(edit.x);
      const nextY = roundCanvasCoord(edit.y);
      if (target.x === nextX && target.y === nextY) return canvas;
      const nodes = canvas.nodes.slice();
      nodes[index] = { ...target, x: nextX, y: nextY };
      return { ...canvas, nodes };
    }

    case "clone": {
      if (
        !edit.newId ||
        !Number.isFinite(edit.x) ||
        !Number.isFinite(edit.y) ||
        canvas.nodes.some((node) => node.id === edit.newId) ||
        canvas.edges.some((edge) => edge.id === edit.newId)
      ) {
        return canvas;
      }
      const source = canvas.nodes.find((node) => node.id === edit.id);
      if (!source) return canvas;
      const cloned: JsonCanvasNode = {
        ...source,
        id: edit.newId,
        x: roundCanvasCoord(edit.x),
        y: roundCanvasCoord(edit.y),
      };
      return { ...canvas, nodes: [...canvas.nodes, cloned] };
    }

    case "connect": {
      const { edge } = edit;
      if (
        !edge.id ||
        edge.source === edge.target ||
        !canvas.nodes.some((node) => node.id === edge.source) ||
        !canvas.nodes.some((node) => node.id === edge.target) ||
        canvas.edges.some(
          (existing) =>
            existing.id === edge.id ||
            (existing.fromNode === edge.source &&
              existing.toNode === edge.target &&
              existing.fromSide === edge.sourceSide &&
              existing.toSide === edge.targetSide),
        )
      ) {
        return canvas;
      }
      return {
        ...canvas,
        edges: [...canvas.edges, edgeToJsonCanvasEdge(edge)],
      };
    }

    case "move-selection": {
      const cardUpdates = new Map<string, { x: number; y: number }>();
      for (const item of edit.cards) {
        if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) continue;
        cardUpdates.set(item.id, {
          x: roundCanvasCoord(item.x),
          y: roundCanvasCoord(item.y),
        });
      }
      const groupUpdates = new Map<
        string,
        { x: number; y: number; width: number; height: number }
      >();
      for (const item of edit.groups ?? []) {
        if (
          !Number.isFinite(item.x) ||
          !Number.isFinite(item.y) ||
          !Number.isFinite(item.width) ||
          !Number.isFinite(item.height) ||
          item.width < GROUP_FRAME_MIN ||
          item.height < GROUP_FRAME_MIN
        ) {
          continue;
        }
        groupUpdates.set(item.id, {
          x: roundCanvasCoord(item.x),
          y: roundCanvasCoord(item.y),
          width: roundCanvasCoord(Math.min(GROUP_FRAME_MAX, item.width)),
          height: roundCanvasCoord(Math.min(GROUP_FRAME_MAX, item.height)),
        });
      }
      let changed = false;
      const nodes = canvas.nodes.map((node) => {
        if (node.type === "group") {
          const frame = groupUpdates.get(node.id);
          if (
            !frame ||
            (node.x === frame.x &&
              node.y === frame.y &&
              node.width === frame.width &&
              node.height === frame.height)
          ) {
            return node;
          }
          changed = true;
          return { ...node, ...frame };
        }
        const pos = cardUpdates.get(node.id);
        if (!pos || (node.x === pos.x && node.y === pos.y)) return node;
        changed = true;
        return { ...node, x: pos.x, y: pos.y };
      });
      return changed ? { ...canvas, nodes } : canvas;
    }

    case "clone-cards": {
      if (!edit.items.length) return canvas;
      const used = new Set<string>([
        ...canvas.nodes.map((n) => n.id),
        ...canvas.edges.map((e) => e.id),
      ]);
      const additions: JsonCanvasNode[] = [];
      for (const item of edit.items) {
        if (
          !item.newId ||
          used.has(item.newId) ||
          !Number.isFinite(item.x) ||
          !Number.isFinite(item.y)
        ) {
          continue;
        }
        const source = canvas.nodes.find((n) => n.id === item.id);
        if (!source) continue;
        used.add(item.newId);
        additions.push({
          ...source,
          id: item.newId,
          x: roundCanvasCoord(item.x),
          y: roundCanvasCoord(item.y),
        });
      }
      return additions.length
        ? { ...canvas, nodes: [...canvas.nodes, ...additions] }
        : canvas;
    }

    case "resize-card": {
      if (
        !Number.isFinite(edit.x) ||
        !Number.isFinite(edit.y) ||
        !Number.isFinite(edit.width) ||
        !Number.isFinite(edit.height)
      ) {
        return canvas;
      }
      const index = canvas.nodes.findIndex(
        (node) => node.id === edit.id && node.type !== "group",
      );
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      const nextX = roundCanvasCoord(edit.x);
      const nextY = roundCanvasCoord(edit.y);
      const nextW = roundCanvasCoord(
        Math.min(CARD_MAX_SIZE, Math.max(CARD_MIN_SIZE, edit.width)),
      );
      const nextH = roundCanvasCoord(
        Math.min(CARD_MAX_SIZE, Math.max(CARD_MIN_SIZE, edit.height)),
      );
      if (
        target.x === nextX &&
        target.y === nextY &&
        target.width === nextW &&
        target.height === nextH
      ) {
        return canvas;
      }
      const nodes = canvas.nodes.slice();
      nodes[index] = {
        ...target,
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      };
      return { ...canvas, nodes };
    }

    case "recolor-cards": {
      const targetIds = new Set(edit.ids);
      if (!targetIds.size) return canvas;
      let changed = false;
      const nodes = canvas.nodes.map((node) => {
        if (node.type === "group" || !targetIds.has(node.id)) return node;
        const nextNode = applyCanvasColor(node, edit.color);
        if (nextNode !== node) changed = true;
        return nextNode;
      });
      return changed ? { ...canvas, nodes } : canvas;
    }

    case "delete-cards":
      return removeNodesAndEdges(canvas, new Set(edit.ids), new Set());

    case "create-card": {
      const { card } = edit;
      if (
        !card.id ||
        canvas.nodes.some((node) => node.id === card.id) ||
        canvas.edges.some((edge) => edge.id === card.id) ||
        !Number.isFinite(card.x) ||
        !Number.isFinite(card.y) ||
        !Number.isFinite(card.width) ||
        !Number.isFinite(card.height) ||
        card.width < CARD_MIN_SIZE ||
        card.height < CARD_MIN_SIZE
      ) {
        return canvas;
      }
      const color = mapCardColorToCanvasPreset(card.color);
      const created: JsonCanvasNode =
        isCanvasCardMeta(card.data) && card.data.canvasType === "file"
          ? {
              id: card.id,
              type: "file",
              file: card.data.file,
              ...(card.data.subpath ? { subpath: card.data.subpath } : {}),
              x: roundCanvasCoord(card.x),
              y: roundCanvasCoord(card.y),
              width: roundCanvasCoord(Math.min(CARD_MAX_SIZE, card.width)),
              height: roundCanvasCoord(Math.min(CARD_MAX_SIZE, card.height)),
              ...(color ? { color } : {}),
            }
          : {
              id: card.id,
              type: "text",
              x: roundCanvasCoord(card.x),
              y: roundCanvasCoord(card.y),
              width: roundCanvasCoord(Math.min(CARD_MAX_SIZE, card.width)),
              height: roundCanvasCoord(Math.min(CARD_MAX_SIZE, card.height)),
              text: card.content ?? "",
              ...(color ? { color } : {}),
            };
      return { ...canvas, nodes: [...canvas.nodes, created] };
    }

    case "update-card-content": {
      const index = canvas.nodes.findIndex(
        (node) =>
          node.id === edit.id &&
          (node.type === "text" || node.type === "file"),
      );
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      const nextHeight =
        edit.height !== undefined && Number.isFinite(edit.height)
          ? roundCanvasCoord(
              Math.min(CARD_MAX_SIZE, Math.max(CARD_MIN_SIZE, edit.height)),
            )
          : target.height;
      if (target.type === "file") {
        if (target.height === nextHeight) return canvas;
        const nodes = canvas.nodes.slice();
        nodes[index] = { ...target, height: nextHeight };
        return { ...canvas, nodes };
      }
      if ((target.text ?? "") === edit.content && target.height === nextHeight) {
        return canvas;
      }
      const nodes = canvas.nodes.slice();
      nodes[index] = { ...target, text: edit.content, height: nextHeight };
      return { ...canvas, nodes };
    }

    case "update-edge": {
      const index = canvas.edges.findIndex((edge) => edge.id === edit.id);
      if (index === -1) return canvas;
      const current = canvas.edges[index]!;
      let next: JsonCanvasEdge = current;
      let changed = false;

      if (edit.patch.label !== undefined) {
        const cleaned = cleanSingleLine(edit.patch.label, LINK_LABEL_LIMIT);
        const prevLabel = typeof current.label === "string" ? current.label : "";
        if (cleaned !== prevLabel) {
          changed = true;
          if (cleaned) {
            next = { ...next, label: cleaned };
          } else {
            const copy = { ...next };
            delete copy.label;
            next = copy;
          }
        }
      }

      if (edit.patch.color !== undefined) {
        const colored = applyCanvasColor(next, edit.patch.color);
        if (colored !== next) {
          changed = true;
          next = colored;
        }
      }

      if (edit.patch.arrow !== undefined) {
        const prevArrow = mapEdgeArrow(next.fromEnd, next.toEnd);
        if (prevArrow !== edit.patch.arrow) {
          changed = true;
          next = applyCanvasArrow(next, edit.patch.arrow);
        }
      }

      if (!changed) return canvas;
      const edges = canvas.edges.slice();
      edges[index] = next;
      return { ...canvas, edges };
    }

    case "reconnect-edge": {
      const index = canvas.edges.findIndex((edge) => edge.id === edit.id);
      if (
        index === -1 ||
        edit.source === edit.target ||
        !canvas.nodes.some((node) => node.id === edit.source) ||
        !canvas.nodes.some((node) => node.id === edit.target)
      ) {
        return canvas;
      }
      const current = canvas.edges[index]!;
      if (
        current.fromNode === edit.source &&
        current.fromSide === edit.sourceSide &&
        current.toNode === edit.target &&
        current.toSide === edit.targetSide
      ) {
        return canvas;
      }
      const duplicate = canvas.edges.some(
        (existing) =>
          existing.id !== edit.id &&
          existing.fromNode === edit.source &&
          existing.toNode === edit.target &&
          existing.fromSide === edit.sourceSide &&
          existing.toSide === edit.targetSide,
      );
      if (duplicate) return canvas;
      const edges = canvas.edges.slice();
      edges[index] = {
        ...current,
        fromNode: edit.source,
        fromSide: edit.sourceSide,
        toNode: edit.target,
        toSide: edit.targetSide,
      };
      return { ...canvas, edges };
    }

    case "delete-edges":
      return removeNodesAndEdges(canvas, new Set(), new Set(edit.ids));

    case "create-group": {
      const { group } = edit;
      if (
        !group.id ||
        canvas.nodes.some((node) => node.id === group.id) ||
        canvas.edges.some((edge) => edge.id === group.id) ||
        !Number.isFinite(group.x) ||
        !Number.isFinite(group.y) ||
        !Number.isFinite(group.width) ||
        !Number.isFinite(group.height) ||
        group.width < GROUP_FRAME_MIN ||
        group.height < GROUP_FRAME_MIN
      ) {
        return canvas;
      }
      const color = mapCardColorToCanvasPreset(group.color);
      const label = cleanSingleLine(group.name, GROUP_NAME_LIMIT) || "Group";
      const created: JsonCanvasNode = {
        id: group.id,
        type: "group",
        x: roundCanvasCoord(group.x),
        y: roundCanvasCoord(group.y),
        width: roundCanvasCoord(Math.min(GROUP_FRAME_MAX, group.width)),
        height: roundCanvasCoord(Math.min(GROUP_FRAME_MAX, group.height)),
        label,
        ...(color ? { color } : {}),
      };
      return { ...canvas, nodes: [...canvas.nodes, created] };
    }

    case "resize-group": {
      if (
        !Number.isFinite(edit.x) ||
        !Number.isFinite(edit.y) ||
        !Number.isFinite(edit.width) ||
        !Number.isFinite(edit.height) ||
        edit.width < GROUP_FRAME_MIN ||
        edit.height < GROUP_FRAME_MIN
      ) {
        return canvas;
      }
      const index = canvas.nodes.findIndex(
        (node) => node.id === edit.id && node.type === "group",
      );
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      const nextX = roundCanvasCoord(edit.x);
      const nextY = roundCanvasCoord(edit.y);
      const nextW = roundCanvasCoord(Math.min(GROUP_FRAME_MAX, edit.width));
      const nextH = roundCanvasCoord(Math.min(GROUP_FRAME_MAX, edit.height));
      if (
        target.x === nextX &&
        target.y === nextY &&
        target.width === nextW &&
        target.height === nextH
      ) {
        return canvas;
      }
      const nodes = canvas.nodes.slice();
      nodes[index] = {
        ...target,
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      };
      return { ...canvas, nodes };
    }

    case "rename-group": {
      const cleaned = cleanSingleLine(edit.name, GROUP_NAME_LIMIT);
      if (!cleaned) return canvas;
      const index = canvas.nodes.findIndex(
        (node) => node.id === edit.id && node.type === "group",
      );
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      if (target.label === cleaned) return canvas;
      const nodes = canvas.nodes.slice();
      nodes[index] = { ...target, label: cleaned };
      return { ...canvas, nodes };
    }

    case "recolor-group": {
      const index = canvas.nodes.findIndex(
        (node) => node.id === edit.id && node.type === "group",
      );
      if (index === -1) return canvas;
      const target = canvas.nodes[index]!;
      const nextNode = applyCanvasColor(target, edit.color);
      if (nextNode === target) return canvas;
      const nodes = canvas.nodes.slice();
      nodes[index] = nextNode;
      return { ...canvas, nodes };
    }

    case "ungroup": {
      const groupIds = new Set(edit.ids);
      const removeIds = new Set(
        canvas.nodes
          .filter((node) => node.type === "group" && groupIds.has(node.id))
          .map((node) => node.id),
      );
      return removeNodesAndEdges(canvas, removeIds, new Set());
    }

    case "delete-selection": {
      const removeNodeIds = new Set<string>(edit.cardIds ?? []);
      if (edit.groupIds?.length) {
        const gSet = new Set(edit.groupIds);
        for (const node of canvas.nodes) {
          if (node.type === "group" && gSet.has(node.id)) {
            removeNodeIds.add(node.id);
          }
        }
      }
      return removeNodesAndEdges(
        canvas,
        removeNodeIds,
        new Set(edit.edgeIds ?? []),
      );
    }
  }
}

export function serializeJsonCanvas(canvas: JsonCanvasDocument): string {
  return `${JSON.stringify(canvas, null, 2)}\n`;
}
