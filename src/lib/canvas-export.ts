import { serializeJsonCanvas } from "./canvas-adapter.ts";
import {
  reconstructMentionMarkdown,
  resolveFilePathToMentionTarget,
} from "./mentions.ts";
import type {
  JsonCanvasDocument,
  JsonCanvasNode,
  MentionCatalog,
} from "./types";
import { createZipArchive, type CreateZipOptions } from "./zip.ts";

export interface ExportedBundleFile {
  /** Vault-root-relative POSIX path, e.g. "notes/spatial-anchoring.md". */
  path: string;
  /** UTF-8 Markdown file payload. */
  content: string;
}

export interface CanvasExportPlan {
  kind: "canvas" | "zip";
  /** Final browser download filename (".zip" when bundling referenced files, else ".canvas"). */
  downloadFilename: string;
  /** Normalized ".canvas" filename placed at archive root or downloaded directly. */
  canvasFilename: string;
  /** JSON Canvas document with resolved file node paths aligned to bundle paths. */
  canvas: JsonCanvasDocument;
  /** Deduplicated referenced Markdown files in deterministic path order. */
  files: ExportedBundleFile[];
}

export interface CanvasExportPayload {
  filename: string;
  mimeType: string;
  bytes: Uint8Array<ArrayBuffer>;
}

const UTF8_ENCODER = new TextEncoder();

function normalizeExportCanvasFilename(rawFilename: string): {
  canvasFilename: string;
  baseName: string;
} {
  const cleaned = rawFilename
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/^\.+/, "");
  const fallback = cleaned && cleaned.length > 0 ? cleaned : "board.canvas";
  const canvasFilename = fallback.toLowerCase().endsWith(".canvas")
    ? fallback
    : `${fallback}.canvas`;
  const baseName = canvasFilename.replace(/\.canvas$/i, "") || "board";
  return { canvasFilename, baseName };
}

/**
 * Inspects the live JSON Canvas document and plans either:
 * - a Vault-root `.zip` bundle (`<name>.canvas` + referenced `.md` files) when
 *   one or more `type: "file"` nodes resolve to known content files, or
 * - a standalone `.canvas` download when no resolvable file nodes are present.
 */
export function planCanvasExport(
  filename: string,
  canvas: JsonCanvasDocument,
  mentions?: MentionCatalog,
  fileOverrides?: Readonly<Record<string, string>>,
): CanvasExportPlan {
  const { canvasFilename, baseName } = normalizeExportCanvasFilename(filename);
  const bundledFiles = new Map<string, string>();
  let nodesChanged = false;

  const alignedNodes: JsonCanvasNode[] = canvas.nodes.map((node) => {
    if (
      node.type !== "file" ||
      typeof node.file !== "string" ||
      node.file.trim().length === 0
    ) {
      return node;
    }

    const resolved = resolveFilePathToMentionTarget(node.file, mentions);
    if (!resolved) {
      return node;
    }

    if (!bundledFiles.has(resolved.relPath)) {
      const markdown =
        fileOverrides?.[resolved.relPath] ??
        resolved.rawMarkdown ??
        reconstructMentionMarkdown(resolved);
      bundledFiles.set(resolved.relPath, markdown);
    }

    if (node.file === resolved.relPath) {
      return node;
    }

    nodesChanged = true;
    return { ...node, file: resolved.relPath };
  });

  const alignedCanvas = nodesChanged ? { ...canvas, nodes: alignedNodes } : canvas;
  const files: ExportedBundleFile[] = Array.from(bundledFiles.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, content]) => ({ path, content }));

  if (files.length > 0) {
    return {
      kind: "zip",
      downloadFilename: `${baseName}.zip`,
      canvasFilename,
      canvas: alignedCanvas,
      files,
    };
  }

  return {
    kind: "canvas",
    downloadFilename: canvasFilename,
    canvasFilename,
    canvas: alignedCanvas,
    files: [],
  };
}

/**
 * Builds the final binary download payload for a planned canvas or ZIP bundle export.
 */
export function buildCanvasExportPayload(
  plan: CanvasExportPlan,
  options?: CreateZipOptions,
): CanvasExportPayload {
  const canvasJson = serializeJsonCanvas(plan.canvas);

  if (plan.kind === "zip") {
    const bytes = createZipArchive(
      [
        { path: plan.canvasFilename, content: canvasJson },
        ...plan.files.map((file) => ({ path: file.path, content: file.content })),
      ],
      options,
    );
    return {
      filename: plan.downloadFilename,
      mimeType: "application/zip",
      bytes,
    };
  }

  const encoded = UTF8_ENCODER.encode(canvasJson);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const bytes = new Uint8Array(buffer);
  bytes.set(encoded);
  return {
    filename: plan.downloadFilename,
    mimeType: "application/json;charset=utf-8",
    bytes,
  };
}

export function formatCanvasExportLabel(
  plan: CanvasExportPlan,
  isDirty = false,
): string {
  const prefix = isDirty ? "Export edited" : "Export";
  if (plan.kind === "zip") {
    const count = plan.files.length;
    const noun = count === 1 ? "file" : "files";
    return `${prefix} ${plan.downloadFilename} (.canvas + ${count} ${noun})`;
  }
  return `${prefix} ${plan.downloadFilename}`;
}
