"use client";

import * as React from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  RotateCcw,
  Type,
  Undo2,
} from "lucide-react";
import {
  BoardViewer,
  type BoardCreationTool,
  type BoardEdit,
  type BoardHandle,
  type BoardScene,
  type Card,
} from "@quipu/ui";
import "@quipu/ui/styles.css";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Button } from "@/components/ui/button";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  isCanvasCardMeta,
  serializeJsonCanvas,
} from "@/lib/canvas-adapter";
import type { JsonCanvasDocument, WhiteboardData } from "@/lib/types";

const MAX_HISTORY_STEPS = 50;

export interface WhiteboardViewProps {
  whiteboard: WhiteboardData | null;
  postTitle?: string;
}

interface HistoryEntry {
  scene: BoardScene;
  canvas: JsonCanvasDocument;
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function renderCanvasCustomCard(card: Card): React.ReactNode {
  if (card.kind !== "custom" || !isCanvasCardMeta(card.data)) return undefined;

  if (card.data.canvasType === "file") {
    return (
      <div className="flex h-full flex-col justify-center gap-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-[var(--q-muted)]">
          <FileText className="size-3.5 shrink-0" />
          <span>File</span>
        </div>
        <div className="break-all font-mono text-[13px] leading-snug text-[var(--q-fg)]">
          {card.data.file}
          {card.data.subpath ? (
            <span className="text-[var(--q-muted)]">{card.data.subpath}</span>
          ) : null}
        </div>
      </div>
    );
  }

  const { url } = card.data;
  const safe = isSafeHttpUrl(url);
  return (
    <div className="flex h-full flex-col justify-center gap-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-[var(--q-muted)]">
        <ExternalLink className="size-3.5 shrink-0" />
        <span>Link</span>
      </div>
      {safe ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-[13px] leading-snug text-[var(--q-link)] underline underline-offset-2"
        >
          {url}
        </a>
      ) : (
        <div className="break-all font-mono text-[13px] leading-snug text-[var(--q-fg)]">
          {url}
        </div>
      )}
    </div>
  );
}

function downloadCanvas(filename: string, canvas: JsonCanvasDocument) {
  const safeFilename = filename.endsWith(".canvas")
    ? filename
    : `${filename}.canvas`;
  const payload = serializeJsonCanvas(canvas);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = safeFilename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

interface WhiteboardSessionProps {
  whiteboard: WhiteboardData;
  postTitle?: string;
}

function WhiteboardSession({ whiteboard, postTitle }: WhiteboardSessionProps) {
  const { resolvedTheme } = useTheme();
  const viewerRef = React.useRef<BoardHandle>(null);
  const [zoom, setZoom] = React.useState(1);
  const [creationTool, setCreationTool] =
    React.useState<BoardCreationTool>("select");

  const initialEntry = React.useMemo<HistoryEntry>(
    () => ({
      scene: canvasToBoardScene(whiteboard.canvas),
      canvas: whiteboard.canvas,
    }),
    [whiteboard.canvas],
  );

  const [state, setState] = React.useState<{
    entries: HistoryEntry[];
    index: number;
  }>(() => ({
    entries: [initialEntry],
    index: 0,
  }));

  const current = state.entries[state.index] ?? initialEntry;
  const canUndo = state.index > 0;
  const canRedo = state.index < state.entries.length - 1;
  const isDirty = current.scene !== initialEntry.scene;

  const handleChange = React.useCallback(
    (nextScene: BoardScene, edit: BoardEdit) => {
      setState((prev) => {
        const active = prev.entries[prev.index] ?? initialEntry;
        const nextCanvas = applyBoardEditToCanvas(active.canvas, edit);
        const start = Math.max(0, prev.index - (MAX_HISTORY_STEPS - 1));
        const entries = [
          ...prev.entries.slice(start, prev.index + 1),
          { scene: nextScene, canvas: nextCanvas },
        ];
        return { entries, index: entries.length - 1 };
      });
    },
    [initialEntry],
  );

  const handleUndo = React.useCallback(() => {
    setState((prev) =>
      prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev,
    );
  }, []);

  const handleRedo = React.useCallback(() => {
    setState((prev) =>
      prev.index < prev.entries.length - 1
        ? { ...prev, index: prev.index + 1 }
        : prev,
    );
  }, []);

  const handleReset = React.useCallback(() => {
    setState({ entries: [initialEntry], index: 0 });
    setCreationTool("select");
    viewerRef.current?.fit();
  }, [initialEntry]);

  const handleDownload = React.useCallback(() => {
    downloadCanvas(whiteboard.filename, current.canvas);
  }, [whiteboard.filename, current.canvas]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          Boolean(target.closest("input, textarea, select")))
      ) {
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z") {
        if (event.shiftKey) {
          if (canRedo) {
            event.preventDefault();
            handleRedo();
          }
        } else if (canUndo) {
          event.preventDefault();
          handleUndo();
        }
      } else if (key === "y" && !event.shiftKey && canRedo) {
        event.preventDefault();
        handleRedo();
      }
    },
    [canRedo, canUndo, handleRedo, handleUndo],
  );

  const selectTool = (tool: BoardCreationTool) => {
    setCreationTool((prev) =>
      tool === prev && tool !== "select" ? "select" : tool,
    );
  };

  const toolBtnClass = (active: boolean) =>
    active
      ? "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
      : "text-muted-foreground hover:text-foreground";

  return (
    <section
      aria-label={postTitle ? `Whiteboard for ${postTitle}` : "Whiteboard"}
      className="relative h-full w-full overflow-hidden bg-board-canvas"
      onKeyDown={handleKeyDown}
    >
      <BoardViewer
        ref={viewerRef}
        scene={current.scene}
        theme={resolvedTheme}
        creationTool={creationTool}
        onCreationToolChange={setCreationTool}
        label={postTitle ? `Whiteboard for ${postTitle}` : "Whiteboard"}
        renderCard={renderCanvasCustomCard}
        onChange={handleChange}
        onZoomChange={setZoom}
      />

      {/* Bottom-left editing history & export controls */}
      <div
        role="toolbar"
        aria-label="Whiteboard actions"
        className="pointer-events-auto absolute bottom-3 left-3 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-background/90 p-1 shadow-xs backdrop-blur-sm"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          disabled={!canUndo}
          onClick={handleUndo}
          aria-label="Undo"
          title="Undo (⌘Z)"
          className="text-muted-foreground hover:text-foreground"
        >
          <Undo2 className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          disabled={!canRedo}
          onClick={handleRedo}
          aria-label="Redo"
          title="Redo (⇧⌘Z)"
          className="text-muted-foreground hover:text-foreground"
        >
          <Redo2 className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          disabled={!isDirty}
          onClick={handleReset}
          aria-label="Reset whiteboard changes"
          title="Reset changes"
          className="text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="size-3.5" />
        </Button>
        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
        <Button
          type="button"
          variant="ghost"
          size="compact"
          onClick={handleDownload}
          aria-label={`Download ${whiteboard.filename}`}
          title={
            isDirty
              ? `Download edited ${whiteboard.filename}`
              : `Download ${whiteboard.filename}`
          }
          className="relative gap-1.5 text-muted-foreground hover:text-foreground"
        >
          <Download className="size-3.5" />
          <span className="hidden font-mono text-[11px] sm:inline">.canvas</span>
          {isDirty ? (
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-board-selection"
            />
          ) : null}
        </Button>
      </div>

      {/* Bottom-right creation tool & camera zoom controls */}
      <div
        role="toolbar"
        aria-label="Whiteboard tools and zoom"
        className="pointer-events-auto absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-background/90 p-1 shadow-xs backdrop-blur-sm"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          aria-label="Select"
          aria-pressed={creationTool === "select"}
          title="Select (V)"
          onClick={() => selectTool("select")}
          className={toolBtnClass(creationTool === "select")}
        >
          <MousePointer2 className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          aria-label="Text"
          aria-pressed={creationTool === "text"}
          title="New text card (T)"
          onClick={() => selectTool("text")}
          className={toolBtnClass(creationTool === "text")}
        >
          <Type className="size-3.5" />
        </Button>
        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => viewerRef.current?.zoomBy(1 / 1.25)}
          aria-label="Zoom out"
          title="Zoom out"
          className="text-muted-foreground hover:text-foreground"
        >
          <Minus className="size-3.5" />
        </Button>
        <output
          aria-label="Zoom level"
          className="min-w-11 px-1 text-center font-mono text-[11px] tabular-nums text-muted-foreground select-none"
        >
          {Math.round(zoom * 100)}%
        </output>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => viewerRef.current?.zoomBy(1.25)}
          aria-label="Zoom in"
          title="Zoom in"
          className="text-muted-foreground hover:text-foreground"
        >
          <Plus className="size-3.5" />
        </Button>
        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => viewerRef.current?.fit()}
          aria-label="Fit board"
          title="Fit board"
          className="text-muted-foreground hover:text-foreground"
        >
          <Maximize className="size-3.5" />
        </Button>
      </div>
    </section>
  );
}

/**
 * Interactive whiteboard view powered by `@quipu/ui`.
 * Accepts a parsed JSON Canvas 1.0 payload, projects it into `BoardScene`,
 * and losslessly patches visitor edits back onto the original `.canvas` for download.
 */
export function WhiteboardView({ whiteboard, postTitle }: WhiteboardViewProps) {
  if (!whiteboard) {
    return (
      <section
        aria-label="Empty whiteboard"
        className="garden-board-grid flex h-full w-full items-center justify-center p-6"
      >
        <p className="select-none text-sm text-muted-foreground/70">
          Empty whiteboard
        </p>
      </section>
    );
  }

  return (
    <WhiteboardSession
      key={whiteboard.filename}
      whiteboard={whiteboard}
      postTitle={postTitle}
    />
  );
}
