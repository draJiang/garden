"use client";

import * as React from "react";
import {
  ExternalLink,
  FileText,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Type,
} from "lucide-react";
import {
  applyBoardEdit,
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
  createMentionCardId,
  findCardIdForMention,
  isCanvasCardMeta,
  mentionTargetToCard,
  serializeJsonCanvas,
} from "@/lib/canvas-adapter";
import {
  buildCanvasExportPayload,
  formatCanvasExportLabel,
  planCanvasExport,
} from "@/lib/canvas-export";
import {
  applyFileOverridesToCatalog,
  computeMentionInsertFrame,
  normalizeContentPath,
  resolveFilePathToMentionTarget,
  resolveMentionTarget,
  rewriteCardMarkdownMentions,
  stripMarkdownExt,
  updateNoteRawMarkdown,
} from "@/lib/mentions";
import {
  clearStoredWhiteboard,
  loadStoredWhiteboardState,
  saveStoredWhiteboard,
  subscribeWhiteboardStorage,
  type WhiteboardFileOverrides,
} from "@/lib/whiteboard-storage";
import type {
  JsonCanvasDocument,
  MentionCatalog,
  MentionTarget,
  WhiteboardData,
} from "@/lib/types";

const MAX_HISTORY_STEPS = 50;

export interface WhiteboardExportState {
  isDirty: boolean;
  label: string;
}

export interface WhiteboardViewHandle {
  /**
   * Locate an existing card matching `target`, or insert it into the current
   * viewport (initializing an interactive board first if none exists).
   */
  openMention(target: MentionTarget): "focused" | "inserted";
  /** Export the current whiteboard as a `.canvas` file or `.zip` bundle. */
  exportCanvas(): void;
}

export interface WhiteboardViewProps {
  whiteboard: WhiteboardData | null;
  postTitle?: string;
  postSlug?: string;
  mentions?: MentionCatalog;
  onWhiteboardActivated?: (filename: string) => void;
  onExportStateChange?: (state: WhiteboardExportState | null) => void;
  ref?: React.Ref<WhiteboardViewHandle>;
}

interface HistoryEntry {
  scene: BoardScene;
  canvas: JsonCanvasDocument;
  fileOverrides: WhiteboardFileOverrides;
}

interface SessionState {
  entries: HistoryEntry[];
  index: number;
  /** Incremented only on local user mutations so mount/external sync never writes back. */
  localRevision: number;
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

function triggerDownload(
  filename: string,
  mimeType: string,
  bytes: Uint8Array<ArrayBuffer>,
) {
  const blob = new Blob([bytes], { type: mimeType });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function syncEditedFileCardInScene(
  scene: BoardScene,
  baseTarget: MentionTarget,
  updatedTarget: MentionTarget,
  effectiveMentions?: MentionCatalog,
): BoardScene {
  const targetPathNoExt = stripMarkdownExt(
    normalizeContentPath(baseTarget.relPath).toLowerCase(),
  );
  const nextContent = rewriteCardMarkdownMentions(
    updatedTarget.content,
    effectiveMentions,
  );
  let changed = false;

  const cards = scene.cards.map((card) => {
    if (
      card.kind !== "note" ||
      !isCanvasCardMeta(card.data) ||
      card.data.canvasType !== "file"
    ) {
      return card;
    }
    const matchesKey =
      card.data.targetKey !== undefined &&
      card.data.targetKey === baseTarget.key;
    const matchesPath =
      stripMarkdownExt(normalizeContentPath(card.data.file).toLowerCase()) ===
      targetPathNoExt;
    if (!matchesKey && !matchesPath) return card;
    if (card.title === updatedTarget.title && card.content === nextContent) {
      return card;
    }
    changed = true;
    return {
      ...card,
      title: updatedTarget.title,
      content: nextContent,
    };
  });

  return changed ? { ...scene, cards } : scene;
}

function buildInsertedMentionEntry(
  base: HistoryEntry,
  target: MentionTarget,
  viewport: ReturnType<BoardHandle["getViewport"]>,
  mentions?: MentionCatalog,
): { entry: HistoryEntry; edit: BoardEdit; card: Card } {
  const effectiveMentions = applyFileOverridesToCatalog(
    mentions,
    base.fileOverrides,
  );
  const effectiveTarget = effectiveMentions?.[target.key] ?? target;
  const frame = computeMentionInsertFrame(
    effectiveTarget,
    viewport,
    base.scene.cards,
  );
  const existingIds = new Set<string>([
    ...base.canvas.nodes.map((n) => n.id),
    ...base.canvas.edges.map((e) => e.id),
    ...base.scene.cards.map((c) => c.id),
    ...base.scene.groups.map((g) => g.id),
  ]);
  const card = mentionTargetToCard(
    effectiveTarget,
    { id: createMentionCardId(effectiveTarget, existingIds), ...frame },
    effectiveMentions,
  );
  const edit: BoardEdit = { type: "create-card", card };
  const nextScene = applyBoardEdit(base.scene, edit);
  const nextCanvas = applyBoardEditToCanvas(base.canvas, edit);
  return {
    entry: {
      scene: nextScene,
      canvas: nextCanvas,
      fileOverrides: base.fileOverrides,
    },
    edit,
    card,
  };
}

interface WhiteboardSessionProps {
  whiteboard: WhiteboardData;
  postTitle?: string;
  mentions?: MentionCatalog;
  initialMention?: MentionTarget | null;
  onExportStateChange?: (state: WhiteboardExportState | null) => void;
  ref?: React.Ref<WhiteboardViewHandle>;
}

function WhiteboardSession({
  whiteboard,
  postTitle,
  mentions,
  initialMention,
  onExportStateChange,
  ref,
}: WhiteboardSessionProps) {
  const { resolvedTheme } = useTheme();
  const instanceId = React.useId();
  const viewerRef = React.useRef<BoardHandle>(null);
  const [zoom, setZoom] = React.useState(1);
  const [creationTool, setCreationTool] =
    React.useState<BoardCreationTool>("select");

  const initialEntry = React.useMemo<HistoryEntry>(
    () => ({
      scene: canvasToBoardScene(whiteboard.canvas, mentions),
      canvas: whiteboard.canvas,
      fileOverrides: {},
    }),
    [whiteboard.canvas, mentions],
  );
  const initialSerialized = React.useMemo(
    () => serializeJsonCanvas(whiteboard.canvas),
    [whiteboard.canvas],
  );

  const initialFocusRef = React.useRef<{ id: string; enter: boolean } | null>(
    null,
  );

  const [state, setState] = React.useState<SessionState>(() => {
    if (initialMention) {
      const existingId = findCardIdForMention(
        initialEntry.scene,
        initialMention,
      );
      if (existingId) {
        initialFocusRef.current = { id: existingId, enter: false };
        return { entries: [initialEntry], index: 0, localRevision: 0 };
      }
      const { entry, card } = buildInsertedMentionEntry(
        initialEntry,
        initialMention,
        null,
        mentions,
      );
      initialFocusRef.current = { id: card.id, enter: true };
      return {
        entries: [initialEntry, entry],
        index: 1,
        localRevision: 1,
      };
    }
    return {
      entries: [initialEntry],
      index: 0,
      localRevision: 0,
    };
  });
  const lastPersistedRevisionRef = React.useRef(0);

  const current = state.entries[state.index] ?? initialEntry;
  const currentRef = React.useRef<HistoryEntry>(current);
  currentRef.current = current;

  const currentSerialized = React.useMemo(
    () => serializeJsonCanvas(current.canvas),
    [current.canvas],
  );
  const hasFileOverrides = Object.keys(current.fileOverrides).length > 0;
  const canUndo = state.index > 0;
  const canRedo = state.index < state.entries.length - 1;
  const isDirty = currentSerialized !== initialSerialized || hasFileOverrides;

  const exportPlan = React.useMemo(
    () =>
      planCanvasExport(
        whiteboard.filename,
        current.canvas,
        mentions,
        current.fileOverrides,
      ),
    [whiteboard.filename, current.canvas, mentions, current.fileOverrides],
  );
  const exportLabel = formatCanvasExportLabel(exportPlan, isDirty);

  React.useEffect(() => {
    onExportStateChange?.({ isDirty, label: exportLabel });
  }, [exportLabel, isDirty, onExportStateChange]);

  React.useEffect(() => {
    const initialFocus = initialFocusRef.current;
    if (!initialFocus) return;
    initialFocusRef.current = null;
    viewerRef.current?.focusCard(initialFocus.id, {
      mode: "center",
      animate: false,
      enter: initialFocus.enter,
    });
  }, []);

  React.useEffect(() => {
    const applyStored = (onlyIfUntouched: boolean) => {
      const stored = loadStoredWhiteboardState(whiteboard.filename);
      if (!stored) {
        if (!onlyIfUntouched) {
          setState((prev) => ({
            entries: [initialEntry],
            index: 0,
            localRevision: prev.localRevision,
          }));
        }
        return;
      }

      const storedHasOverrides = Object.keys(stored.fileOverrides).length > 0;
      if (
        serializeJsonCanvas(stored.canvas) === initialSerialized &&
        !storedHasOverrides
      ) {
        clearStoredWhiteboard(whiteboard.filename, { sourceId: instanceId });
        if (!onlyIfUntouched) {
          setState((prev) => ({
            entries: [initialEntry],
            index: 0,
            localRevision: prev.localRevision,
          }));
        }
        return;
      }

      const effectiveMentions = applyFileOverridesToCatalog(
        mentions,
        stored.fileOverrides,
      );
      const restoredEntry: HistoryEntry = {
        scene: canvasToBoardScene(stored.canvas, effectiveMentions),
        canvas: stored.canvas,
        fileOverrides: stored.fileOverrides,
      };
      setState((prev) => {
        if (onlyIfUntouched && prev.localRevision > 0) return prev;
        return {
          entries: [restoredEntry],
          index: 0,
          localRevision: prev.localRevision,
        };
      });
    };

    applyStored(true);

    return subscribeWhiteboardStorage(whiteboard.filename, (sourceId) => {
      if (sourceId === instanceId) return;
      applyStored(false);
    });
  }, [whiteboard.filename, initialEntry, initialSerialized, instanceId, mentions]);

  React.useEffect(() => {
    if (state.localRevision === lastPersistedRevisionRef.current) return;
    lastPersistedRevisionRef.current = state.localRevision;

    if (!isDirty) {
      clearStoredWhiteboard(whiteboard.filename, { sourceId: instanceId });
    } else {
      saveStoredWhiteboard(whiteboard.filename, current.canvas, {
        sourceId: instanceId,
        fileOverrides: current.fileOverrides,
      });
    }
  }, [
    state.localRevision,
    current.canvas,
    current.fileOverrides,
    isDirty,
    whiteboard.filename,
    instanceId,
  ]);

  const handleChange = React.useCallback(
    (nextScene: BoardScene, edit: BoardEdit) => {
      setState((prev) => {
        const active = prev.entries[prev.index] ?? initialEntry;
        const nextCanvas = applyBoardEditToCanvas(active.canvas, edit);
        let nextFileOverrides = active.fileOverrides;
        let resolvedScene = nextScene;

        if (edit.type === "update-card-content") {
          const editedNode = active.canvas.nodes.find(
            (node) => node.id === edit.id,
          );
          if (
            editedNode?.type === "file" &&
            typeof editedNode.file === "string"
          ) {
            const baseTarget = resolveFilePathToMentionTarget(
              editedNode.file,
              mentions,
            );
            if (baseTarget && baseTarget.kind === "note") {
              const prevEffectiveMentions = applyFileOverridesToCatalog(
                mentions,
                active.fileOverrides,
              );
              const currentTarget =
                resolveFilePathToMentionTarget(
                  editedNode.file,
                  prevEffectiveMentions,
                ) ?? baseTarget;
              const nextRaw = updateNoteRawMarkdown(
                currentTarget,
                { content: edit.content, title: edit.title },
                prevEffectiveMentions,
              );

              if (
                baseTarget.rawMarkdown !== undefined &&
                nextRaw === baseTarget.rawMarkdown
              ) {
                if (baseTarget.relPath in active.fileOverrides) {
                  const copy = { ...active.fileOverrides };
                  delete copy[baseTarget.relPath];
                  nextFileOverrides = copy;
                }
              } else {
                nextFileOverrides = {
                  ...active.fileOverrides,
                  [baseTarget.relPath]: nextRaw,
                };
              }

              const nextEffectiveMentions = applyFileOverridesToCatalog(
                mentions,
                nextFileOverrides,
              );
              const updatedTarget =
                nextEffectiveMentions?.[baseTarget.key] ?? baseTarget;
              resolvedScene = syncEditedFileCardInScene(
                nextScene,
                baseTarget,
                updatedTarget,
                nextEffectiveMentions,
              );
            }
          }
        }

        const start = Math.max(0, prev.index - (MAX_HISTORY_STEPS - 1));
        const entries = [
          ...prev.entries.slice(start, prev.index + 1),
          {
            scene: resolvedScene,
            canvas: nextCanvas,
            fileOverrides: nextFileOverrides,
          },
        ];
        return {
          entries,
          index: entries.length - 1,
          localRevision: prev.localRevision + 1,
        };
      });
    },
    [initialEntry, mentions],
  );

  const openMention = React.useCallback(
    (target: MentionTarget): "focused" | "inserted" => {
      const active = currentRef.current;
      const existingId = findCardIdForMention(active.scene, target);
      if (existingId) {
        viewerRef.current?.focusCard(existingId, {
          mode: "center",
          animate: true,
        });
        return "focused";
      }

      const viewport = viewerRef.current?.getViewport() ?? null;
      const { entry, edit, card } = buildInsertedMentionEntry(
        active,
        target,
        viewport,
        mentions,
      );
      currentRef.current = entry;
      handleChange(entry.scene, edit);
      if (viewport) {
        viewerRef.current?.focusCard(card.id, {
          mode: "reveal",
          animate: true,
          enter: true,
        });
      } else {
        viewerRef.current?.focusCard(card.id, {
          mode: "center",
          animate: false,
          enter: true,
        });
      }
      return "inserted";
    },
    [handleChange, mentions],
  );

  const handleExport = React.useCallback(() => {
    const payload = buildCanvasExportPayload(exportPlan);
    triggerDownload(payload.filename, payload.mimeType, payload.bytes);
  }, [exportPlan]);

  React.useImperativeHandle(
    ref,
    () => ({
      openMention,
      exportCanvas: handleExport,
    }),
    [openMention, handleExport],
  );

  const handleBoardReference = React.useCallback(
    (rawId: string) => {
      if (!mentions) return;
      let decoded = rawId;
      try {
        decoded = decodeURIComponent(rawId);
      } catch {
        // Keep raw id when percent-decoding fails.
      }
      const target =
        mentions[decoded] ?? resolveMentionTarget(decoded, mentions);
      if (target) {
        openMention(target);
      }
    },
    [mentions, openMention],
  );

  const handleUndo = React.useCallback(() => {
    setState((prev) =>
      prev.index > 0
        ? {
            ...prev,
            index: prev.index - 1,
            localRevision: prev.localRevision + 1,
          }
        : prev,
    );
  }, []);

  const handleRedo = React.useCallback(() => {
    setState((prev) =>
      prev.index < prev.entries.length - 1
        ? {
            ...prev,
            index: prev.index + 1,
            localRevision: prev.localRevision + 1,
          }
        : prev,
    );
  }, []);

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
        onOpenReference={handleBoardReference}
        onChange={handleChange}
        onZoomChange={setZoom}
      />

      {current.scene.cards.length === 0 && current.scene.groups.length === 0 ? (
        <p className="pointer-events-none absolute inset-0 z-0 flex select-none items-center justify-center text-sm text-muted-foreground/70">
          Double-click to add a note
        </p>
      ) : null}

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
          onClick={() => viewerRef.current?.fit({ animate: true })}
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
 * hydrates file-backed Note/Highlight cards, auto-saves visitor edits to
 * browser localStorage, and supports locating or inserting Note/Highlight
 * Mentions directly from the companion article.
 */
export function WhiteboardView({
  whiteboard,
  postTitle,
  postSlug,
  mentions,
  onWhiteboardActivated,
  onExportStateChange,
  ref,
}: WhiteboardViewProps) {
  const sessionRef = React.useRef<WhiteboardViewHandle>(null);
  const [ephemeral, setEphemeral] = React.useState<{
    whiteboard: WhiteboardData;
    initialMention: MentionTarget;
  } | null>(null);

  React.useEffect(() => {
    setEphemeral(null);
  }, [postSlug, whiteboard]);

  const blankWhiteboard = React.useMemo<WhiteboardData>(() => {
    const safeBase = (postSlug || "about")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return {
      filename: `${safeBase || "board"}.canvas`,
      nodeCount: 0,
      edgeCount: 0,
      canvas: { nodes: [], edges: [] },
    };
  }, [postSlug]);

  // Unconfigured boards fall back to a blank, fully interactive session.
  const activeWhiteboard =
    whiteboard ?? ephemeral?.whiteboard ?? blankWhiteboard;

  React.useEffect(() => {
    if (!activeWhiteboard) {
      onExportStateChange?.(null);
    }
  }, [activeWhiteboard, onExportStateChange]);

  React.useImperativeHandle(
    ref,
    () => ({
      openMention(target) {
        if (sessionRef.current) {
          return sessionRef.current.openMention(target);
        }
        const safeBase = (postSlug || "about")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "");
        const filename = `${safeBase || "board"}.canvas`;
        const created: WhiteboardData = {
          filename,
          nodeCount: 0,
          edgeCount: 0,
          canvas: { nodes: [], edges: [] },
        };
        setEphemeral({ whiteboard: created, initialMention: target });
        onWhiteboardActivated?.(filename);
        return "inserted";
      },
      exportCanvas() {
        sessionRef.current?.exportCanvas();
      },
    }),
    [onWhiteboardActivated, postSlug],
  );

  return (
    <WhiteboardSession
      ref={sessionRef}
      key={activeWhiteboard.filename}
      whiteboard={activeWhiteboard}
      postTitle={postTitle}
      mentions={mentions}
      initialMention={whiteboard ? null : ephemeral?.initialMention ?? null}
      onExportStateChange={onExportStateChange}
    />
  );
}
