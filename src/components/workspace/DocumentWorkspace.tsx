"use client";

import * as React from "react";
import { Download, Layers, PanelLeft } from "lucide-react";
import { ArticleView } from "@/components/article/ArticleView";
import { Button } from "@/components/ui/button";
import {
  WhiteboardView,
  type WhiteboardExportState,
  type WhiteboardViewHandle,
} from "@/components/whiteboard/WhiteboardView";
import {
  articleHighlightToMentionTarget,
  createArticleHighlightId,
  loadStoredArticleHighlights,
  mergeArticleHighlightsIntoMentions,
  saveStoredArticleHighlights,
  subscribeArticleHighlightsStorage,
  type ArticleHighlight,
  type ArticleTextAnchor,
} from "@/lib/article-highlights";
import {
  DEFAULT_HIGHLIGHT_COLOR,
  type HighlightColor,
} from "@/lib/highlight-color";
import type { MentionTarget, PostDocument } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ResizeHandle } from "./ResizeHandle";
import {
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  useWorkspace,
} from "./WorkspaceProvider";

interface DocumentWorkspaceProps {
  post: PostDocument;
}

export function DocumentWorkspace({ post }: DocumentWorkspaceProps) {
  const {
    sidebarCollapsed,
    toggleSidebarCollapsed,
    splitRatio,
    setSplitRatio,
    resetSplitRatio,
    setMobileDrawerOpen,
  } = useWorkspace();

  const storageSourceId = React.useId();
  const [mobilePane, setMobilePane] = React.useState<"article" | "whiteboard">(
    "article",
  );
  const [desktopActivatedFilename, setDesktopActivatedFilename] =
    React.useState<string | null>(null);
  const [mobileActivatedFilename, setMobileActivatedFilename] = React.useState<
    string | null
  >(null);
  const [desktopExportState, setDesktopExportState] =
    React.useState<WhiteboardExportState | null>(null);
  const [mobileExportState, setMobileExportState] =
    React.useState<WhiteboardExportState | null>(null);
  const [articleHighlights, setArticleHighlights] = React.useState<
    ArticleHighlight[]
  >([]);
  const articleHighlightsRef = React.useRef<ArticleHighlight[]>([]);
  articleHighlightsRef.current = articleHighlights;

  const splitContainerRef = React.useRef<HTMLDivElement | null>(null);
  const desktopWhiteboardRef = React.useRef<WhiteboardViewHandle>(null);
  const mobileWhiteboardRef = React.useRef<WhiteboardViewHandle>(null);

  React.useEffect(() => {
    setMobilePane("article");
    setDesktopActivatedFilename(null);
    setMobileActivatedFilename(null);
    setDesktopExportState(null);
    setMobileExportState(null);
  }, [post.slug]);

  React.useEffect(() => {
    const initial = loadStoredArticleHighlights(post.slug);
    articleHighlightsRef.current = initial;
    setArticleHighlights(initial);

    return subscribeArticleHighlightsStorage(post.slug, (sourceId) => {
      if (sourceId === storageSourceId) return;
      const next = loadStoredArticleHighlights(post.slug);
      articleHighlightsRef.current = next;
      setArticleHighlights(next);
    });
  }, [post.slug, storageSourceId]);

  const effectiveMentions = React.useMemo(
    () =>
      mergeArticleHighlightsIntoMentions(
        post.mentions,
        articleHighlights,
        post.slug,
        post.title,
      ),
    [post.mentions, articleHighlights, post.slug, post.title],
  );
  const articleHighlightIds = React.useMemo(
    () => articleHighlights.map((h) => h.id),
    [articleHighlights],
  );

  const commitHighlights = React.useCallback(
    (next: ArticleHighlight[]) => {
      articleHighlightsRef.current = next;
      setArticleHighlights(next);
      saveStoredArticleHighlights(post.slug, next, {
        sourceId: storageSourceId,
      });
    },
    [post.slug, storageSourceId],
  );

  const addHighlight = React.useCallback(
    (anchor: ArticleTextAnchor, pane: "desktop" | "mobile") => {
      const existing = articleHighlightsRef.current.find(
        (h) =>
          h.startOffset === anchor.startOffset &&
          h.endOffset === anchor.endOffset &&
          h.exact === anchor.exact,
      );
      let highlight = existing;
      if (!highlight) {
        highlight = {
          id: createArticleHighlightId(),
          ...anchor,
          color: DEFAULT_HIGHLIGHT_COLOR,
          note: "",
          createdAt: Date.now(),
        };
        commitHighlights([...articleHighlightsRef.current, highlight]);
      }
      const target = articleHighlightToMentionTarget(
        highlight,
        post.slug,
        post.title,
      );
      const boardRef =
        pane === "desktop" ? desktopWhiteboardRef : mobileWhiteboardRef;
      boardRef.current?.openMention(target);
    },
    [commitHighlights, post.slug, post.title],
  );

  const handleDesktopAddHighlight = React.useCallback(
    (anchor: ArticleTextAnchor) => addHighlight(anchor, "desktop"),
    [addHighlight],
  );

  const handleMobileAddHighlight = React.useCallback(
    (anchor: ArticleTextAnchor) => addHighlight(anchor, "mobile"),
    [addHighlight],
  );

  const locateHighlight = React.useCallback(
    (highlight: ArticleHighlight, pane: "desktop" | "mobile") => {
      const target = articleHighlightToMentionTarget(
        highlight,
        post.slug,
        post.title,
      );
      const boardRef =
        pane === "desktop" ? desktopWhiteboardRef : mobileWhiteboardRef;
      boardRef.current?.openMention(target);
    },
    [post.slug, post.title],
  );

  const handleDesktopLocateHighlight = React.useCallback(
    (highlight: ArticleHighlight) => locateHighlight(highlight, "desktop"),
    [locateHighlight],
  );

  const handleMobileLocateHighlight = React.useCallback(
    (highlight: ArticleHighlight) => locateHighlight(highlight, "mobile"),
    [locateHighlight],
  );

  const handleLocateHighlightOnMobileBoard = React.useCallback(
    (highlight: ArticleHighlight) => {
      const target = articleHighlightToMentionTarget(
        highlight,
        post.slug,
        post.title,
      );
      setMobilePane("whiteboard");
      mobileWhiteboardRef.current?.openMention(target);
    },
    [post.slug, post.title],
  );

  const handleUpdateHighlightNote = React.useCallback(
    (id: string, note: string) => {
      const current = articleHighlightsRef.current;
      const existing = current.find((h) => h.id === id);
      if (!existing || existing.note === note) return;
      const updated: ArticleHighlight = { ...existing, note };
      commitHighlights(current.map((h) => (h.id === id ? updated : h)));
      const target = articleHighlightToMentionTarget(
        updated,
        post.slug,
        post.title,
      );
      desktopWhiteboardRef.current?.syncHighlightCard(target);
      mobileWhiteboardRef.current?.syncHighlightCard(target);
    },
    [commitHighlights, post.slug, post.title],
  );

  const handleChangeHighlightColor = React.useCallback(
    (id: string, color: HighlightColor) => {
      const current = articleHighlightsRef.current;
      const existing = current.find((h) => h.id === id);
      if (!existing || existing.color === color) return;
      const updated: ArticleHighlight = { ...existing, color };
      commitHighlights(current.map((h) => (h.id === id ? updated : h)));
      const target = articleHighlightToMentionTarget(
        updated,
        post.slug,
        post.title,
      );
      desktopWhiteboardRef.current?.syncHighlightCard(target, {
        updateColor: true,
      });
      mobileWhiteboardRef.current?.syncHighlightCard(target, {
        updateColor: true,
      });
    },
    [commitHighlights, post.slug, post.title],
  );

  const handleRemoveHighlight = React.useCallback(
    (id: string) => {
      const current = articleHighlightsRef.current;
      const existing = current.find((h) => h.id === id);
      if (!existing) return;
      commitHighlights(current.filter((h) => h.id !== id));
      const target = articleHighlightToMentionTarget(
        existing,
        post.slug,
        post.title,
      );
      desktopWhiteboardRef.current?.removeHighlightCard(target);
      mobileWhiteboardRef.current?.removeHighlightCard(target);
    },
    [commitHighlights, post.slug, post.title],
  );

  const handleHighlightCardRecolored = React.useCallback(
    (highlightId: string, color: HighlightColor) => {
      const current = articleHighlightsRef.current;
      const existing = current.find((h) => h.id === highlightId);
      if (!existing || existing.color === color) return;
      const updated: ArticleHighlight = { ...existing, color };
      commitHighlights(
        current.map((h) => (h.id === highlightId ? updated : h)),
      );
    },
    [commitHighlights],
  );

  const handleDesktopMention = React.useCallback((target: MentionTarget) => {
    desktopWhiteboardRef.current?.openMention(target);
  }, []);

  const handleMobileMention = React.useCallback((target: MentionTarget) => {
    setMobilePane("whiteboard");
    mobileWhiteboardRef.current?.openMention(target);
  }, []);

  const leftPaneStyle = { flex: `${splitRatio} 1 0%` };
  const rightPaneStyle = { flex: `${1 - splitRatio} 1 0%` };
  const isMobileWhiteboard = mobilePane === "whiteboard";
  const desktopWhiteboardFilename =
    post.whiteboard?.filename ?? desktopActivatedFilename;
  const mobileWhiteboardFilename =
    post.whiteboard?.filename ?? mobileActivatedFilename;
  const hasMobileWhiteboard = Boolean(mobileWhiteboardFilename);
  const desktopExportLabel =
    desktopExportState?.label ??
    (desktopWhiteboardFilename
      ? `Export ${desktopWhiteboardFilename}`
      : "Export whiteboard");
  const mobileExportLabel =
    mobileExportState?.label ??
    (mobileWhiteboardFilename
      ? `Export ${mobileWhiteboardFilename}`
      : "Export whiteboard");

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Mobile titlebar (< md): [Menu] Active Post Title [Export?] [Whiteboard toggle] */}
      <header className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border bg-muted/30 px-2 md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open sidebar"
          className="text-muted-foreground"
        >
          <PanelLeft className="size-4" />
        </Button>
        <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium text-foreground select-none">
          {post.title}
        </span>
        {isMobileWhiteboard && mobileWhiteboardFilename ? (
          <Button
            type="button"
            variant="ghost"
            size="compact"
            onClick={() => mobileWhiteboardRef.current?.exportCanvas()}
            aria-label={mobileExportLabel}
            title={mobileExportLabel}
            className="relative shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <Download className="size-3.5" />
            <span className="hidden text-[11px] font-medium sm:inline">
              Export
            </span>
            {mobileExportState?.isDirty ? (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-board-selection"
              />
            ) : null}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          aria-label={isMobileWhiteboard ? "Show article" : "Show whiteboard"}
          aria-pressed={isMobileWhiteboard}
          title={isMobileWhiteboard ? "Show article" : "Show whiteboard"}
          onClick={() =>
            setMobilePane((prev) =>
              prev === "article" ? "whiteboard" : "article",
            )
          }
          className={cn(
            "relative text-muted-foreground",
            isMobileWhiteboard &&
              "bg-sidebar-accent text-sidebar-accent-foreground",
          )}
        >
          <Layers className="size-4" />
          {hasMobileWhiteboard && !isMobileWhiteboard ? (
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 size-1.5 rounded-full bg-board-selection"
            />
          ) : null}
        </Button>
      </header>

      {/* Mobile single-pane view (keep whiteboard mounted to preserve edits & mention insertions) */}
      <div className="min-h-0 flex-1 overflow-hidden md:hidden">
        <div className={cn("h-full w-full", isMobileWhiteboard && "hidden")}>
          <ArticleView
            title={post.title}
            date={post.date}
            content={post.content}
            isAbout={post.isAbout}
            mentions={effectiveMentions}
            onOpenMention={handleMobileMention}
            highlights={articleHighlights}
            onAddHighlight={handleMobileAddHighlight}
            onLocateHighlight={handleMobileLocateHighlight}
            onLocateHighlightOnMobileBoard={handleLocateHighlightOnMobileBoard}
            onUpdateHighlightNote={handleUpdateHighlightNote}
            onChangeHighlightColor={handleChangeHighlightColor}
            onRemoveHighlight={handleRemoveHighlight}
          />
        </div>
        <div className={cn("h-full w-full", !isMobileWhiteboard && "hidden")}>
          <WhiteboardView
            ref={mobileWhiteboardRef}
            whiteboard={post.whiteboard}
            postTitle={post.title}
            postSlug={post.slug}
            mentions={effectiveMentions}
            onWhiteboardActivated={setMobileActivatedFilename}
            onExportStateChange={setMobileExportState}
            onHighlightCardRecolored={handleHighlightCardRecolored}
            onHighlightCardNoteUpdated={handleUpdateHighlightNote}
            articleHighlightIds={articleHighlightIds}
          />
        </div>
      </div>

      {/* Tablet & desktop resizable 2-pane split with full-height continuous divider */}
      <div
        ref={splitContainerRef}
        className="hidden h-full min-h-0 flex-1 overflow-hidden md:flex"
      >
        <div
          style={leftPaneStyle}
          className="relative flex h-full min-w-0 flex-col overflow-hidden"
        >
          {/* Floating sidebar toggles (no titlebar) */}
          <div className="absolute left-2 top-2 z-10 flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-compact"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open sidebar"
              className="text-muted-foreground lg:hidden"
            >
              <PanelLeft className="size-4" />
            </Button>
            {sidebarCollapsed ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-compact"
                onClick={toggleSidebarCollapsed}
                aria-label="Expand sidebar"
                title="Expand sidebar (⌘/)"
                className="hidden text-muted-foreground lg:inline-flex"
              >
                <PanelLeft className="size-4" />
              </Button>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ArticleView
              title={post.title}
              date={post.date}
              content={post.content}
              isAbout={post.isAbout}
              mentions={effectiveMentions}
              onOpenMention={handleDesktopMention}
              highlights={articleHighlights}
              onAddHighlight={handleDesktopAddHighlight}
              onLocateHighlight={handleDesktopLocateHighlight}
              onUpdateHighlightNote={handleUpdateHighlightNote}
              onChangeHighlightColor={handleChangeHighlightColor}
              onRemoveHighlight={handleRemoveHighlight}
            />
          </div>
        </div>

        <ResizeHandle
          ariaLabel="Resize article and whiteboard panes"
          value={Math.round(splitRatio * 100)}
          min={Math.round(MIN_SPLIT_RATIO * 100)}
          max={Math.round(MAX_SPLIT_RATIO * 100)}
          keyboardStep={4}
          onDragStart={() => {
            const width =
              splitContainerRef.current?.getBoundingClientRect().width ?? 0;
            return width * splitRatio;
          }}
          onDragMove={(_clientX, startPx, deltaX) => {
            const width =
              splitContainerRef.current?.getBoundingClientRect().width ?? 0;
            if (width <= 0) return;
            setSplitRatio((startPx + deltaX) / width);
          }}
          onStep={(nextPercent) => setSplitRatio(nextPercent / 100)}
          onReset={resetSplitRatio}
          className="bg-transparent"
        />

        <div
          style={rightPaneStyle}
          className="flex h-full min-w-0 flex-col overflow-hidden py-2 pr-2"
        >
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {desktopWhiteboardFilename ? (
              <Button
                type="button"
                variant="ghost"
                size="compact"
                onClick={() => desktopWhiteboardRef.current?.exportCanvas()}
                aria-label={desktopExportLabel}
                title={desktopExportLabel}
                className="absolute right-2 top-2 z-10 gap-1.5 bg-background/70 text-muted-foreground backdrop-blur hover:text-foreground"
              >
                <Download className="size-3.5" />
                <span className="text-[11px] font-medium">Export</span>
                {desktopExportState?.isDirty ? (
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-board-selection"
                  />
                ) : null}
              </Button>
            ) : null}
            <WhiteboardView
              ref={desktopWhiteboardRef}
              whiteboard={post.whiteboard}
              postTitle={post.title}
              postSlug={post.slug}
              mentions={effectiveMentions}
              onWhiteboardActivated={setDesktopActivatedFilename}
              onExportStateChange={setDesktopExportState}
              onHighlightCardRecolored={handleHighlightCardRecolored}
              onHighlightCardNoteUpdated={handleUpdateHighlightNote}
              articleHighlightIds={articleHighlightIds}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

