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
}

export interface YearGroup {
  year: string;
  posts: PostMeta[];
}
