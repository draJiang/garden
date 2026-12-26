export interface JsonCanvasNode {
  id: string;
  type: "text" | "file" | "link" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  file?: string;
  subpath?: string;
  url?: string;
  label?: string;
  background?: string;
  backgroundStyle?: "cover" | "ratio" | "repeat";
  color?: string;
  [key: string]: unknown;
}

export interface JsonCanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: "top" | "right" | "bottom" | "left";
  fromEnd?: "none" | "arrow";
  toNode: string;
  toSide?: "top" | "right" | "bottom" | "left";
  toEnd?: "none" | "arrow";
  color?: string;
  label?: string;
  [key: string]: unknown;
}

export interface JsonCanvasDocument {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  [key: string]: unknown;
}

export interface WhiteboardData {
  filename: string;
  nodeCount: number;
  edgeCount: number;
  canvas: JsonCanvasDocument;
}

export type MentionTargetKind = "note" | "highlight";

export interface MentionTarget {
  /** Stable canonical key, e.g. "note:notes/calm.md" or "highlight:highlights/quote.md". */
  key: string;
  kind: MentionTargetKind;
  /** Content-root-relative POSIX path, e.g. "notes/calm.md" or "books/Dune/highlights/water.md". */
  relPath: string;
  /** Optional explicit ID from frontmatter `id` or `quipu://highlight/<id>` URI. */
  id?: string;
  /** Display title (Note title, or Highlight source/book name). */
  title: string;
  /** Compact inline chip label used when a mention has no explicit alias. */
  label: string;
  /** Source name for highlights (book or conversation title). */
  source?: string;
  /** Quoted excerpt for highlights. */
  quote?: string;
  /** Markdown body (Note content or Highlight annotation). */
  content: string;
  /** Verbatim source Markdown file contents (including YAML frontmatter) for lossless export. */
  rawMarkdown?: string;
  /** Optional color name/preset from frontmatter. */
  color?: string;
}

export type MentionCatalog = Record<string, MentionTarget>;

export interface PostMeta {
  slug: string;
  title: string;
  date: string;
  year: string;
  monthDay: string;
  summary?: string;
  whiteboardFile?: string;
  hasWhiteboard: boolean;
  isAbout?: boolean;
}

export interface PostDocument extends PostMeta {
  content: string;
  whiteboard: WhiteboardData | null;
  mentions: MentionCatalog;
}

export interface YearGroup {
  year: string;
  posts: PostMeta[];
}
