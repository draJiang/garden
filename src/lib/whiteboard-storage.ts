import type {
  JsonCanvasDocument,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "./types";

export const WHITEBOARD_STORAGE_PREFIX = "garden:whiteboard:v1:";
const WHITEBOARD_STORAGE_VERSION = 1;
const VALID_NODE_TYPES = new Set<JsonCanvasNode["type"]>([
  "text",
  "file",
  "link",
  "group",
]);

export type WhiteboardFileOverrides = Record<string, string>;

export interface StoredWhiteboardRecord {
  version: 1;
  canvas: JsonCanvasDocument;
  fileOverrides?: WhiteboardFileOverrides;
  updatedAt: number;
}

export interface StoredWhiteboardState {
  canvas: JsonCanvasDocument;
  fileOverrides: WhiteboardFileOverrides;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveWhiteboardOptions {
  storage?: StorageLike | null;
  sourceId?: string;
  now?: number;
  fileOverrides?: WhiteboardFileOverrides;
}

export interface ClearWhiteboardOptions {
  storage?: StorageLike | null;
  sourceId?: string;
}

type StorageChangeListener = (sourceId?: string) => void;

const localListeners = new Map<string, Set<StorageChangeListener>>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidFileOverrides(value: unknown): value is WhiteboardFileOverrides {
  if (!isPlainObject(value)) return false;
  for (const [k, v] of Object.entries(value)) {
    if (k.trim().length === 0 || typeof v !== "string") {
      return false;
    }
  }
  return true;
}

function isValidCanvasNode(value: unknown): value is JsonCanvasNode {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.type === "string" &&
    VALID_NODE_TYPES.has(value.type as JsonCanvasNode["type"]) &&
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    typeof value.y === "number" &&
    Number.isFinite(value.y) &&
    typeof value.width === "number" &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    typeof value.height === "number" &&
    Number.isFinite(value.height) &&
    value.height > 0
  );
}

function isValidCanvasEdge(value: unknown): value is JsonCanvasEdge {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.fromNode === "string" &&
    value.fromNode.length > 0 &&
    typeof value.toNode === "string" &&
    value.toNode.length > 0
  );
}

export function isValidJsonCanvasDocument(
  value: unknown,
): value is JsonCanvasDocument {
  if (!isPlainObject(value)) return false;
  if (!Array.isArray(value.nodes) || !Array.isArray(value.edges)) return false;
  return (
    value.nodes.every(isValidCanvasNode) && value.edges.every(isValidCanvasEdge)
  );
}

export function getWhiteboardStorageKey(filename: string): string {
  return `${WHITEBOARD_STORAGE_PREFIX}${filename}`;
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

export function parseStoredWhiteboardState(
  raw: string | null,
): StoredWhiteboardState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    if (parsed.version !== WHITEBOARD_STORAGE_VERSION) return null;
    if (!isValidJsonCanvasDocument(parsed.canvas)) return null;
    if (
      parsed.fileOverrides !== undefined &&
      !isValidFileOverrides(parsed.fileOverrides)
    ) {
      return null;
    }
    return {
      canvas: parsed.canvas,
      fileOverrides: parsed.fileOverrides ? { ...parsed.fileOverrides } : {},
    };
  } catch {
    return null;
  }
}

export function parseStoredWhiteboard(
  raw: string | null,
): JsonCanvasDocument | null {
  return parseStoredWhiteboardState(raw)?.canvas ?? null;
}

export function loadStoredWhiteboardState(
  filename: string,
  storage?: StorageLike | null,
): StoredWhiteboardState | null {
  const target = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(getWhiteboardStorageKey(filename));
    return parseStoredWhiteboardState(raw);
  } catch {
    return null;
  }
}

export function loadStoredWhiteboard(
  filename: string,
  storage?: StorageLike | null,
): JsonCanvasDocument | null {
  return loadStoredWhiteboardState(filename, storage)?.canvas ?? null;
}

export function saveStoredWhiteboard(
  filename: string,
  canvas: JsonCanvasDocument,
  options?: SaveWhiteboardOptions,
): boolean {
  const target =
    options?.storage === undefined
      ? getBrowserLocalStorage()
      : options.storage;
  if (!target) return false;

  const key = getWhiteboardStorageKey(filename);
  const overrides =
    options?.fileOverrides && Object.keys(options.fileOverrides).length > 0
      ? { ...options.fileOverrides }
      : undefined;
  const record: StoredWhiteboardRecord = {
    version: WHITEBOARD_STORAGE_VERSION,
    canvas,
    ...(overrides ? { fileOverrides: overrides } : {}),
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

export function clearStoredWhiteboard(
  filename: string,
  options?: ClearWhiteboardOptions,
): boolean {
  const target =
    options?.storage === undefined
      ? getBrowserLocalStorage()
      : options.storage;
  if (!target) return false;

  const key = getWhiteboardStorageKey(filename);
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

export function subscribeWhiteboardStorage(
  filename: string,
  listener: StorageChangeListener,
): () => void {
  const key = getWhiteboardStorageKey(filename);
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
