import { serializeJsonCanvas } from "./canvas-adapter.ts";
import {
  inferKindFromRawRef,
  reconstructMentionMarkdown,
  resolveFilePathToMentionTarget,
  resolveMentionTarget,
  stripMarkdownExt,
} from "./mentions.ts";
import type {
  JsonCanvasDocument,
  JsonCanvasNode,
  MentionCatalog,
} from "./types";
import { createZipArchive, type CreateZipOptions } from "./zip.ts";

export interface ExportedBundleFile {
  /** Archive-relative POSIX path, e.g. "reading-flow/notes/spatial-anchoring.md". */
  path: string;
  /** UTF-8 Markdown file payload. */
  content: string;
}

export interface CanvasExportPlan {
  kind: "canvas" | "zip";
  /** Final browser download filename (".zip" when bundling referenced files, else ".canvas"). */
  downloadFilename: string;
  /** Normalized ".canvas" filename, e.g. "reading-flow.canvas". */
  canvasFilename: string;
  /** Archive entry path for the .canvas file, e.g. "reading-flow/reading-flow.canvas". */
  canvasEntryPath: string;
  /** Single top-level namespace folder inside the ZIP bundle (undefined for standalone .canvas). */
  bundleFolder?: string;
  /** JSON Canvas document with resolved file node paths prefixed with `bundleFolder/`. */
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

function rewriteBundledWikilinks(
  markdown: string,
  bundleFolder: string,
  bundledRelPaths: ReadonlySet<string>,
  mentions?: MentionCatalog,
): string {
  if (!markdown || !mentions || bundledRelPaths.size === 0) return markdown;
  const segments = markdown.split(
    /(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$|`[^`\n]+`)/gm,
  );
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment.replace(
        /(!?)\[\[([^\]\n]+)\]\]/g,
        (full, bang: string, inner: string) => {
          const pipeMatch = /^([\s\S]*?)(\\?\|)([\s\S]*)$/.exec(inner);
          const targetPart = (pipeMatch ? pipeMatch[1] : inner) ?? "";
          const pipeToken = pipeMatch ? pipeMatch[2] : "";
          const aliasPart = pipeMatch ? pipeMatch[3] : "";

          const hashIdx = targetPart.indexOf("#");
          const rawTarget = (
            hashIdx === -1 ? targetPart : targetPart.slice(0, hashIdx)
          ).trim();
          const subpath = hashIdx === -1 ? "" : targetPart.slice(hashIdx);
          if (!rawTarget) return full;

          const resolved = resolveMentionTarget(
            rawTarget,
            mentions,
            inferKindFromRawRef(rawTarget),
          );
          if (!resolved || !bundledRelPaths.has(resolved.relPath)) {
            return full;
          }

          const nextTarget = `${bundleFolder}/${stripMarkdownExt(resolved.relPath)}${subpath}`;
          if (pipeMatch) {
            return `${bang}[[${nextTarget}${pipeToken}${aliasPart}]]`;
          }
          return `${bang}[[${nextTarget}]]`;
        },
      );
    })
    .join("");
}

/**
 * Inspects the live JSON Canvas document and plans either:
 * - a namespaced `.zip` folder bundle (`<name>/<name>.canvas` + `<name>/<relPath>`)
 *   with `.canvas` `file` paths and intra-bundle wikilinks prefixed by `<name>/`
 *   so dragging the extracted folder into an existing Obsidian vault root never
 *   collides with existing `notes/` or `books/` folders, or
 * - a standalone `.canvas` download when no resolvable file nodes are present.
 */
export function planCanvasExport(
  filename: string,
  canvas: JsonCanvasDocument,
  mentions?: MentionCatalog,
  fileOverrides?: Readonly<Record<string, string>>,
): CanvasExportPlan {
  const { canvasFilename, baseName } = normalizeExportCanvasFilename(filename);
  const bundledByRelPath = new Map<string, string>();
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

    if (!bundledByRelPath.has(resolved.relPath)) {
      const markdown =
        fileOverrides?.[resolved.relPath] ??
        resolved.rawMarkdown ??
        reconstructMentionMarkdown(resolved);
      bundledByRelPath.set(resolved.relPath, markdown);
    }

    const prefixedPath = `${baseName}/${resolved.relPath}`;
    if (node.file === prefixedPath) {
      return node;
    }

    nodesChanged = true;
    return { ...node, file: prefixedPath };
  });

  if (bundledByRelPath.size > 0) {
    const bundledRelPaths = new Set(bundledByRelPath.keys());
    const alignedCanvas = nodesChanged
      ? { ...canvas, nodes: alignedNodes }
      : canvas;
    const files: ExportedBundleFile[] = Array.from(bundledByRelPath.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([relPath, rawContent]) => ({
        path: `${baseName}/${relPath}`,
        content: rewriteBundledWikilinks(
          rawContent,
          baseName,
          bundledRelPaths,
          mentions,
        ),
      }));

    return {
      kind: "zip",
      downloadFilename: `${baseName}.zip`,
      canvasFilename,
      canvasEntryPath: `${baseName}/${canvasFilename}`,
      bundleFolder: baseName,
      canvas: alignedCanvas,
      files,
    };
  }

  return {
    kind: "canvas",
    downloadFilename: canvasFilename,
    canvasFilename,
    canvasEntryPath: canvasFilename,
    canvas,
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
        { path: plan.canvasEntryPath, content: canvasJson },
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
