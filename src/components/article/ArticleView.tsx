"use client";

import * as React from "react";
import { FileText, Highlighter } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTheme } from "@/components/theme/ThemeProvider";
import {
  anchorFromArticleRange,
  highlightRectsMap,
  pointInRects,
  visibleRangeRects,
  type ArticleHighlight,
  type ArticleTextAnchor,
  type HighlightRect,
  type ProjectedSelectionRect,
} from "@/lib/article-highlights";
import {
  highlightColorOf,
  highlightMarkerInk,
  type HighlightColor,
} from "@/lib/highlight-color";
import { createRemarkMentionsPlugin } from "@/lib/mentions";
import type {
  MentionCatalog,
  MentionTarget,
  MentionTargetKind,
} from "@/lib/types";
import { ArticleHighlightPopover } from "./ArticleHighlightPopover";
import { ArticleSelectionToolbar } from "./ArticleSelectionToolbar";

export interface ArticleViewProps {
  title: string;
  date?: string;
  content: string;
  isAbout?: boolean;
  mentions?: MentionCatalog;
  onOpenMention?: (target: MentionTarget) => void;
  highlights?: readonly ArticleHighlight[];
  onAddHighlight?: (anchor: ArticleTextAnchor) => void;
  onLocateHighlight?: (highlight: ArticleHighlight) => void;
  onLocateHighlightOnMobileBoard?: (highlight: ArticleHighlight) => void;
  onUpdateHighlightNote?: (id: string, note: string) => void;
  onChangeHighlightColor?: (id: string, color: HighlightColor) => void;
  onRemoveHighlight?: (id: string) => void;
}

interface MentionAnchorProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  "data-mention-key"?: string;
  "data-mention-kind"?: MentionTargetKind;
  "data-mention-label"?: string;
  "data-mention-missing"?: string;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface HighlightMark {
  id: string;
  color: HighlightColor;
  boxes: Box[];
}

const CLICK_DELAY_MS = 220;

function toBoxes(rects: readonly HighlightRect[], base: DOMRect): Box[] {
  return rects.map((rect) => ({
    left: rect.left - base.left,
    top: rect.top - base.top,
    width: rect.width,
    height: rect.height,
  }));
}

function sameMarks(a: readonly HighlightMark[], b: readonly HighlightMark[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ma = a[i]!;
    const mb = b[i]!;
    if (ma.id !== mb.id || ma.color !== mb.color || ma.boxes.length !== mb.boxes.length) {
      return false;
    }
    for (let j = 0; j < ma.boxes.length; j++) {
      const ba = ma.boxes[j]!;
      const bb = mb.boxes[j]!;
      if (
        ba.left !== bb.left ||
        ba.top !== bb.top ||
        ba.width !== bb.width ||
        ba.height !== bb.height
      ) {
        return false;
      }
    }
  }
  return true;
}

function pointInBoxes(boxes: readonly Box[], x: number, y: number): boolean {
  return boxes.some(
    (b) => x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height,
  );
}

function isSelectionBackward(sel: Selection): boolean {
  if (!sel.anchorNode || !sel.focusNode) return false;
  if (sel.anchorNode === sel.focusNode) {
    return sel.anchorOffset > sel.focusOffset;
  }
  try {
    const probe = document.createRange();
    probe.setStart(sel.anchorNode, sel.anchorOffset);
    probe.setEnd(sel.focusNode, sel.focusOffset);
    return probe.collapsed;
  } catch {
    return false;
  }
}

/**
 * Swap-in boundary for Quipu's shared document/editor styles.
 * Supports Obsidian `[[Wikilinks]]`, Quipu `readspace-reference:` links, `#id`
 * mention chips, and non-mutating article text highlights linked to the board.
 */
export function ArticleView({
  title,
  date,
  content,
  isAbout,
  mentions,
  onOpenMention,
  highlights,
  onAddHighlight,
  onLocateHighlight,
  onLocateHighlightOnMobileBoard,
  onUpdateHighlightNote,
  onChangeHighlightColor,
  onRemoveHighlight,
}: ArticleViewProps) {
  const { resolvedTheme } = useTheme();
  const catalog = React.useMemo(() => mentions ?? {}, [mentions]);
  const highlightList = React.useMemo(() => highlights ?? [], [highlights]);
  const highlightsRef = React.useRef(highlightList);
  highlightsRef.current = highlightList;

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const proseRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const clickTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const [marks, setMarks] = React.useState<HighlightMark[]>([]);
  const [hoverHighlight, setHoverHighlight] = React.useState(false);
  const [selection, setSelection] = React.useState<{
    anchor: ArticleTextAnchor;
    range: Range;
    backward: boolean;
  }>();
  const selectionRef = React.useRef(selection);
  selectionRef.current = selection;
  const [popoverId, setPopoverId] = React.useState<string>();

  const selectionEnabled = Boolean(onAddHighlight);

  const remarkPlugins = React.useMemo(
    () => [remarkGfm, createRemarkMentionsPlugin(catalog)],
    [catalog],
  );

  const components = React.useMemo<Components>(
    () => ({
      a(props) {
        const {
          href,
          children,
          "data-mention-key": mentionKey,
          "data-mention-kind": mentionKind,
          "data-mention-label": mentionLabel,
          "data-mention-missing": mentionMissing,
          ...rest
        } = props as MentionAnchorProps;

        if (mentionKey !== undefined || mentionMissing === "true") {
          const target = mentionKey ? catalog[mentionKey] : undefined;
          const kind: MentionTargetKind =
            target?.kind ??
            (mentionKind === "highlight" ? "highlight" : "note");
          const Icon = kind === "highlight" ? Highlighter : FileText;
          const displayLabel = mentionLabel || target?.label || children;

          if (!target || mentionMissing === "true") {
            return (
              <span
                className="quipu-reference-chip"
                data-reference-missing="true"
                data-mention-kind={kind}
                title="Target unavailable"
              >
                <Icon aria-hidden="true" className="quipu-reference-chip-icon" />
                <span className="max-w-72 truncate">{displayLabel}</span>
              </span>
            );
          }

          const hint =
            kind === "highlight" && target.source
              ? `${target.source} — Locate or insert on whiteboard`
              : `${target.title} — Locate or insert on whiteboard`;

          return (
            <button
              type="button"
              className="quipu-reference-chip"
              data-mention-key={target.key}
              data-mention-kind={kind}
              title={hint}
              onClick={() => onOpenMention?.(target)}
            >
              <Icon aria-hidden="true" className="quipu-reference-chip-icon" />
              <span className="max-w-72 truncate">{displayLabel}</span>
            </button>
          );
        }

        const isExternal =
          typeof href === "string" && /^https?:\/\//i.test(href);
        return (
          <a
            href={href}
            {...(isExternal
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            {...rest}
          >
            {children}
          </a>
        );
      },
      img(props) {
        const { alt = "", ...rest } = props;
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...rest}
            alt={alt}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        );
      },
    }),
    [catalog, onOpenMention],
  );

  const measure = React.useCallback(() => {
    const prose = proseRef.current;
    const wrap = wrapRef.current;
    if (!prose || !wrap) return;
    const base = wrap.getBoundingClientRect();
    if (base.width <= 0 && base.height <= 0) return;
    const list = highlightsRef.current;
    if (list.length === 0) {
      setMarks((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const rects = highlightRectsMap(prose, list);
    const next: HighlightMark[] = [];
    for (const hl of list) {
      const hlRects = rects.get(hl.id);
      if (!hlRects || hlRects.length === 0) continue;
      next.push({
        id: hl.id,
        color: highlightColorOf(hl.color),
        boxes: toBoxes(hlRects, base),
      });
    }
    setMarks((prev) => (sameMarks(prev, next) ? prev : next));
  }, []);

  React.useLayoutEffect(() => {
    measure();
  }, [measure, highlightList, content, resolvedTheme]);

  React.useEffect(() => {
    const prose = proseRef.current;
    if (!prose) return;
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measure())
        : null;
    observer?.observe(prose);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => measure());
    }
    return () => observer?.disconnect();
  }, [measure]);

  React.useEffect(() => {
    setSelection(undefined);
    setPopoverId(undefined);
  }, [content]);

  React.useEffect(() => {
    if (!popoverId) return;
    if (!highlightList.some((h) => h.id === popoverId)) {
      setPopoverId(undefined);
    }
  }, [highlightList, popoverId]);

  React.useEffect(() => {
    if (!selectionEnabled) {
      setSelection(undefined);
      return;
    }
    const evaluate = () => {
      const prose = proseRef.current;
      const sel = window.getSelection();
      if (
        !prose ||
        !sel ||
        sel.rangeCount === 0 ||
        sel.isCollapsed ||
        !sel.anchorNode ||
        !sel.focusNode
      ) {
        setSelection(undefined);
        return;
      }
      const range = sel.getRangeAt(0);
      const anchor = anchorFromArticleRange(prose, range);
      if (!anchor) {
        setSelection(undefined);
        return;
      }
      setSelection({
        anchor,
        range: range.cloneRange(),
        backward: isSelectionBackward(sel),
      });
    };
    const onDown = (event: PointerEvent) => {
      draggingRef.current = Boolean(
        event.target instanceof Node && proseRef.current?.contains(event.target),
      );
    };
    const onUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      evaluate();
    };
    document.addEventListener("selectionchange", evaluate);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    return () => {
      document.removeEventListener("selectionchange", evaluate);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      draggingRef.current = false;
      setSelection(undefined);
    };
  }, [selectionEnabled]);

  React.useEffect(() => {
    return () => {
      clearTimeout(clickTimerRef.current);
    };
  }, []);

  const getSelectionBounds = React.useCallback(():
    | ProjectedSelectionRect
    | undefined => {
    const current = selectionRef.current;
    if (draggingRef.current || !current) return undefined;
    const bounds = scrollRef.current?.getBoundingClientRect();
    if (!bounds || (bounds.width <= 0 && bounds.height <= 0)) return undefined;
    const rects = visibleRangeRects(current.range).filter(
      (rect) => rect.bottom > bounds.top && rect.top < bounds.bottom,
    );
    const rect = current.backward ? rects[0] : rects.at(-1);
    if (!rect) return undefined;
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      direction: current.backward ? "backward" : "forward",
    };
  }, []);

  const dismissSelection = React.useCallback(() => {
    const sel = window.getSelection();
    if (
      sel &&
      sel.rangeCount > 0 &&
      proseRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)
    ) {
      sel.removeAllRanges();
    }
    setSelection(undefined);
  }, []);

  const handleAddToBoard = React.useCallback(() => {
    const current = selectionRef.current;
    if (!current || !onAddHighlight) return;
    onAddHighlight(current.anchor);
    window.getSelection()?.removeAllRanges();
    setSelection(undefined);
  }, [onAddHighlight]);

  const popoverHighlight = popoverId
    ? highlightList.find((h) => h.id === popoverId)
    : undefined;

  const resolvePopoverRects = React.useCallback((): HighlightRect[] => {
    const prose = proseRef.current;
    const scroll = scrollRef.current;
    const target = highlightsRef.current.find((h) => h.id === popoverId);
    if (!prose || !scroll || !target) return [];
    const bounds = scroll.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return [];
    const rects = highlightRectsMap(prose, [target]).get(target.id) ?? [];
    return rects.filter(
      (rect) =>
        rect.right > bounds.left &&
        rect.left < bounds.right &&
        rect.bottom > bounds.top &&
        rect.top < bounds.bottom,
    );
  }, [popoverId]);

  const closePopover = React.useCallback(() => {
    setPopoverId(undefined);
  }, []);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      marks.length === 0 ||
      draggingRef.current ||
      !(event.target instanceof Element) ||
      event.target.closest("button, a")
    ) {
      if (hoverHighlight) setHoverHighlight(false);
      return;
    }
    const base = wrapRef.current?.getBoundingClientRect();
    if (!base) return;
    const x = event.clientX - base.left;
    const y = event.clientY - base.top;
    const over = marks.some((mark) => pointInBoxes(mark.boxes, x, y));
    if (over !== hoverHighlight) setHoverHighlight(over);
  };

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (
      !(event.target instanceof Element) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest("button, a")
    ) {
      return;
    }
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const prose = proseRef.current;
    if (!prose || highlightsRef.current.length === 0) return;
    const rects = highlightRectsMap(prose, highlightsRef.current);
    const hit = [...highlightsRef.current]
      .reverse()
      .find((h) =>
        pointInRects(rects.get(h.id) ?? [], event.clientX, event.clientY),
      );
    if (!hit) return;
    clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      setSelection(undefined);
      onLocateHighlight?.(hit);
      setPopoverId(hit.id);
    }, CLICK_DELAY_MS);
  };

  const canShowPopover = Boolean(
    popoverHighlight &&
      onUpdateHighlightNote &&
      onChangeHighlightColor &&
      onRemoveHighlight,
  );

  return (
    <div ref={scrollRef} className="h-full w-full overflow-y-auto bg-background">
      <article className="mx-auto w-full max-w-[720px] px-5 py-8 md:px-10 md:py-12">
        <header className="mb-8">
          <h1 className="text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-foreground md:text-[2rem]">
            {title}
          </h1>
          {!isAbout && date ? (
            <time
              dateTime={date}
              className="mt-2 block text-xs tabular-nums text-muted-foreground"
            >
              {date}
            </time>
          ) : null}
        </header>
        <div
          ref={wrapRef}
          className={hoverHighlight ? "relative isolate cursor-pointer" : "relative isolate"}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            if (hoverHighlight) setHoverHighlight(false);
          }}
          onClick={handleClick}
          onDoubleClick={() => clearTimeout(clickTimerRef.current)}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              mixBlendMode: resolvedTheme === "dark" ? "screen" : "multiply",
            }}
          >
            {marks.map((mark) =>
              mark.boxes.map((box, index) => (
                <span
                  key={`${mark.id}:${index}`}
                  data-article-highlight={mark.id}
                  data-highlight-color={mark.color}
                  className="absolute rounded-[2px] transition-colors duration-150"
                  style={{
                    left: box.left,
                    top: box.top,
                    width: box.width,
                    height: box.height,
                    backgroundColor: highlightMarkerInk(
                      mark.color,
                      resolvedTheme,
                    ),
                  }}
                />
              )),
            )}
          </div>
          <div ref={proseRef} className="garden-prose">
            <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
              {content}
            </ReactMarkdown>
          </div>
          {selectionEnabled && selection && !popoverId ? (
            <ArticleSelectionToolbar
              getBounds={getSelectionBounds}
              viewport={scrollRef.current}
              text={selection.anchor.exact}
              selectionKey={`${selection.anchor.startOffset}:${selection.anchor.endOffset}:${selection.anchor.exact}`}
              onAddToBoard={handleAddToBoard}
              onDismiss={dismissSelection}
            />
          ) : null}
          {canShowPopover && popoverHighlight ? (
            <ArticleHighlightPopover
              highlight={popoverHighlight}
              viewport={scrollRef.current}
              resolveRects={resolvePopoverRects}
              onUpdateNote={onUpdateHighlightNote!}
              onChangeColor={onChangeHighlightColor!}
              onRemove={onRemoveHighlight!}
              onLocateOnBoard={
                onLocateHighlightOnMobileBoard
                  ? () => onLocateHighlightOnMobileBoard(popoverHighlight)
                  : undefined
              }
              onDismiss={closePopover}
            />
          ) : null}
        </div>
      </article>
    </div>
  );
}

