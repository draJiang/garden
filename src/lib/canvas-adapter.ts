import type {
  BoardEdit,
  BoardScene,
  Card,
  CardColor,
  Edge,
  Frame,
  Group,
  Side,
} from "@quipu/ui";
import type {
  JsonCanvasDocument,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "./types";

export type CanvasCardMeta =
  | { canvasType: "file"; file: string; subpath?: string }
  | { canvasType: "link"; url: string };

const PRESET_COLOR_MAP: Record<string, CardColor> = {
  "1": "rose", // Red
  "2": "amber", // Orange
  "3": "amber", // Yellow
  "4": "green", // Green
  "5": "blue", // Cyan
  "6": "rose", // Purple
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
  if (DIRECT_CARD_COLORS.has(trimmed as CardColor)) {
    return trimmed as CardColor;
  }
  if (trimmed.startsWith("#")) return mapHexToCardColor(trimmed);
  return undefined;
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
 * Projects a standard JSON Canvas 1.0 document into `@quipu/ui`'s `BoardScene`.
 * Keep the original `JsonCanvasDocument` alongside the scene so visitor edits
 * can be patched losslessly via `applyBoardEditToCanvas`.
 */
export function canvasToBoardScene(canvas: JsonCanvasDocument): BoardScene {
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

    // Standard JSON Canvas `text` nodes render as framed cards (`kind: "note"`),
    // because `@quipu/ui` renders default-colored `kind: "text"` with a transparent surface.
    cards.push({
      ...baseFrame,
      kind: "note",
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
  const next: JsonCanvasEdge = {
    id: edge.id,
    fromNode: edge.source,
    fromSide: edge.sourceSide,
    toNode: edge.target,
    toSide: edge.targetSide,
  };
  if (edge.arrow === "source" || edge.arrow === "both") {
    next.fromEnd = "arrow";
  }
  if (edge.arrow === "source" || edge.arrow === "none") {
    next.toEnd = "none";
  }
  if (edge.label) {
    next.label = edge.label;
  }
  return next;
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
  if (edit.type === "move") {
    if (!Number.isFinite(edit.x) || !Number.isFinite(edit.y)) return canvas;
    const index = canvas.nodes.findIndex((node) => node.id === edit.id);
    if (index === -1) return canvas;
    const target = canvas.nodes[index];
    const nextX = roundCanvasCoord(edit.x);
    const nextY = roundCanvasCoord(edit.y);
    if (target.x === nextX && target.y === nextY) return canvas;
    const nodes = canvas.nodes.slice();
    nodes[index] = { ...target, x: nextX, y: nextY };
    return { ...canvas, nodes };
  }

  if (edit.type === "clone") {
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

export function serializeJsonCanvas(canvas: JsonCanvasDocument): string {
  return `${JSON.stringify(canvas, null, 2)}\n`;
}
