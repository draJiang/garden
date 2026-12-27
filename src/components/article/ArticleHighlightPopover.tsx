"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, Copy, LocateFixed, Trash2 } from "lucide-react";
import { QuipuCardEditor, type QuipuCardEditorProps } from "@quipu/ui";
import "@quipu/ui/styles.css";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Button } from "@/components/ui/button";
import { AppTooltip } from "@/components/ui/tooltip";
import {
  placeHighlightPopover,
  type ArticleHighlight,
  type HighlightRect,
} from "@/lib/article-highlights";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_PALETTE,
  highlightColorOf,
  type HighlightColor,
} from "@/lib/highlight-color";

const HIGHLIGHT_NOTE_DEBOUNCE_MS = 250;

type EditorInstance = NonNullable<
  NonNullable<QuipuCardEditorProps["editorRef"]>["current"]
>;

export interface ArticleHighlightPopoverProps {
  highlight: ArticleHighlight;
  viewport: HTMLElement | null;
  resolveRects: () => HighlightRect[];
  onUpdateNote: (id: string, note: string) => void;
  onChangeColor: (id: string, color: HighlightColor) => void;
  onRemove: (id: string) => void;
  onLocateOnBoard?: () => void;
  onDismiss: () => void;
}

export function ArticleHighlightPopover({
  highlight,
  viewport,
  resolveRects,
  onUpdateNote,
  onChangeColor,
  onRemove,
  onLocateOnBoard,
  onDismiss,
}: ArticleHighlightPopoverProps) {
  const { resolvedTheme } = useTheme();
  const popupRef = React.useRef<HTMLDivElement>(null);
  const editorRef = React.useRef<EditorInstance | null>(null);
  const resolveRectsRef = React.useRef(resolveRects);
  resolveRectsRef.current = resolveRects;
  const onUpdateNoteRef = React.useRef(onUpdateNote);
  onUpdateNoteRef.current = onUpdateNote;
  const onDismissRef = React.useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const draftRef = React.useRef<{ highlightId: string; note: string } | null>(
    null,
  );
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const composingRef = React.useRef(false);
  const removedRef = React.useRef(false);

  const [position, setPosition] = React.useState<{
    left: number;
    top: number;
  }>();
  const [copying, setCopying] = React.useState(false);
  const [copyError, setCopyError] = React.useState("");

  const color = highlightColorOf(highlight.color);

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const flushNote = React.useCallback(() => {
    clearTimer();
    if (removedRef.current) {
      draftRef.current = null;
      return;
    }
    const draft = draftRef.current;
    if (!draft) return;
    draftRef.current = null;
    onUpdateNoteRef.current(draft.highlightId, draft.note);
  }, [clearTimer]);

  const scheduleFlush = React.useCallback(() => {
    clearTimer();
    if (!draftRef.current || composingRef.current || removedRef.current) return;
    timerRef.current = setTimeout(flushNote, HIGHLIGHT_NOTE_DEBOUNCE_MS);
  }, [clearTimer, flushNote]);

  const handleDismiss = React.useCallback(() => {
    flushNote();
    onDismissRef.current();
  }, [flushNote]);

  React.useEffect(() => {
    removedRef.current = false;
    setCopyError("");
    setCopying(false);
  }, [highlight.id]);

  React.useEffect(() => {
    return () => {
      flushNote();
    };
  }, [flushNote]);

  React.useLayoutEffect(() => {
    let animation = 0;
    const update = (initial: boolean) => {
      const bounds = viewport?.getBoundingClientRect();
      const rects = resolveRectsRef.current();
      const element = popupRef.current;
      if (!rects.length || !bounds || !element) {
        if (initial) {
          animation = requestAnimationFrame(() => update(false));
          return;
        }
        flushNote();
        onDismissRef.current();
        return;
      }
      const placed = placeHighlightPopover(
        rects,
        { width: element.offsetWidth, height: element.offsetHeight },
        {
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom,
        },
        { width: window.innerWidth, height: window.innerHeight },
      );
      element.dataset.placement = placed.placement;
      setPosition((old) =>
        old?.left === placed.left && old.top === placed.top
          ? old
          : { left: placed.left, top: placed.top },
      );
      animation = requestAnimationFrame(() => update(false));
    };
    update(true);
    return () => cancelAnimationFrame(animation);
  }, [highlight.id, viewport, flushNote]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      event.stopPropagation();
      handleDismiss();
      return;
    }
    if (
      event.key === "Tab" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing
    ) {
      const controls = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [contenteditable="true"], [role="radio"], [role="link"], [tabindex="0"]',
        ),
      );
      if (controls.length === 0) return;
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && index === 0) {
        event.preventDefault();
        controls.at(-1)?.focus();
      } else if (!event.shiftKey && index === controls.length - 1) {
        event.preventDefault();
        controls[0]?.focus();
      }
    }
  };

  const handleCopy = () => {
    setCopying(true);
    setCopyError("");
    const write =
      typeof navigator !== "undefined" && navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(highlight.exact)
        : Promise.reject(new Error("Clipboard unavailable"));
    void write
      .then(
        () => undefined,
        () =>
          setCopyError(
            "Copy failed. Please retry or use the system copy shortcut.",
          ),
      )
      .finally(() => setCopying(false));
  };

  const handleRemove = () => {
    removedRef.current = true;
    clearTimer();
    draftRef.current = null;
    onRemove(highlight.id);
    onDismissRef.current();
  };

  const handleLocate = () => {
    flushNote();
    onDismissRef.current();
    onLocateOnBoard?.();
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close highlight note"
        className="fixed inset-0 z-40 cursor-default"
        onClick={handleDismiss}
      />
      <div
        ref={popupRef}
        role="dialog"
        aria-modal="true"
        aria-label="Highlight note"
        data-highlight-id={highlight.id}
        className="highlight-popover fixed z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-md"
        style={{
          left: position?.left ?? 0,
          top: position?.top ?? 0,
          visibility: position ? "visible" : "hidden",
        }}
        onKeyDown={handleKeyDown}
      >
        <div
          className="flex items-center gap-1"
          onPointerDown={(event) => event.preventDefault()}
        >
          <div className="flex min-w-0 flex-1 items-center">
            <div
              role="radiogroup"
              aria-label="Highlight color"
              data-highlight-color={color}
              className="flex items-center pr-1"
            >
              {HIGHLIGHT_COLORS.map((colorId) => {
                const meta = HIGHLIGHT_COLOR_PALETTE[colorId];
                const chip = meta.swatch[resolvedTheme];
                const selected = color === colorId;
                return (
                  <AppTooltip key={colorId} content={meta.label}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${meta.label} color`}
                      data-highlight-color-option={colorId}
                      className="group flex size-7 items-center justify-center rounded-md transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onChangeColor(highlight.id, colorId)}
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-4 items-center justify-center rounded-full border-[1.5px] transition-transform group-hover:scale-110"
                        style={{
                          backgroundColor: chip.fill,
                          borderColor: selected
                            ? "var(--board-selection)"
                            : chip.border,
                          boxShadow: selected
                            ? "0 0 0 1px var(--board-selection)"
                            : undefined,
                          color: chip.check,
                        }}
                      >
                        {selected ? (
                          <Check
                            className="size-2.5 stroke-[2.75]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                    </button>
                  </AppTooltip>
                );
              })}
            </div>
            <AppTooltip content="Copy" disabled={copying}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Copy"
                disabled={copying}
                onClick={handleCopy}
              >
                <Copy className="size-4" aria-hidden="true" />
              </Button>
            </AppTooltip>
          </div>
          <div className="flex items-center">
            {onLocateOnBoard ? (
              <AppTooltip content="Locate on board">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-foreground md:hidden"
                  aria-label="Locate on board"
                  onClick={handleLocate}
                >
                  <LocateFixed className="size-4" aria-hidden="true" />
                </Button>
              </AppTooltip>
            ) : null}
            <AppTooltip content="Remove highlight">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                aria-label="Remove highlight"
                onClick={handleRemove}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </AppTooltip>
          </div>
        </div>
        {copyError ? (
          <p role="alert" className="px-1 pt-1 text-xs text-destructive">
            {copyError}
          </p>
        ) : null}
        <div className="pt-2">
          <div className="highlight-note rounded-md border border-border bg-transparent shadow-xs">
            <div
              className="highlight-note-surface min-h-24 max-h-60 cursor-text overflow-auto overscroll-none p-3"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  editorRef.current?.focus();
                }
              }}
            >
              <QuipuCardEditor
                key={highlight.id}
                initialMarkdown={highlight.note}
                theme={resolvedTheme}
                ariaLabel="Highlight note text"
                placeholder="Write your thoughts…"
                autoFocus={Boolean(position)}
                commitOnBlur={false}
                editorRef={editorRef}
                onCompositionChange={(composing) => {
                  composingRef.current = composing;
                  if (composing) clearTimer();
                  else scheduleFlush();
                }}
                onChange={(markdown) => {
                  draftRef.current = { highlightId: highlight.id, note: markdown };
                  scheduleFlush();
                }}
                onCommit={(markdown, dirty) => {
                  clearTimer();
                  draftRef.current = null;
                  if (dirty && !removedRef.current) {
                    onUpdateNoteRef.current(highlight.id, markdown);
                  }
                  onDismissRef.current();
                }}
                onEscape={(markdown, dirty) => {
                  clearTimer();
                  draftRef.current = null;
                  if (dirty && !removedRef.current) {
                    onUpdateNoteRef.current(highlight.id, markdown);
                  }
                  onDismissRef.current();
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
