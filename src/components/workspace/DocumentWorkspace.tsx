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
            mentions={post.mentions}
            onOpenMention={handleMobileMention}
          />
        </div>
        <div className={cn("h-full w-full", !isMobileWhiteboard && "hidden")}>
          <WhiteboardView
            ref={mobileWhiteboardRef}
            whiteboard={post.whiteboard}
            postTitle={post.title}
            postSlug={post.slug}
            mentions={post.mentions}
            onWhiteboardActivated={setMobileActivatedFilename}
            onExportStateChange={setMobileExportState}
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
          className="flex h-full min-w-0 flex-col overflow-hidden"
        >
          <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border bg-muted/30 px-2.5">
            {/* Always show drawer button on tablet (< lg); show expand button on desktop when collapsed */}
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
            <span className="min-w-0 truncate px-1 text-sm font-medium text-foreground select-none">
              {post.title}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ArticleView
              title={post.title}
              date={post.date}
              content={post.content}
              isAbout={post.isAbout}
              mentions={post.mentions}
              onOpenMention={handleDesktopMention}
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
        />

        <div
          style={rightPaneStyle}
          className="flex h-full min-w-0 flex-col overflow-hidden"
        >
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 pl-3 pr-2 text-xs text-muted-foreground select-none">
            <div className="flex min-w-0 items-center gap-2">
              <Layers className="size-3.5 shrink-0" />
              {desktopWhiteboardFilename ? (
                <span
                  title={desktopWhiteboardFilename}
                  className="truncate font-mono text-xs font-medium text-foreground/85"
                >
                  {desktopWhiteboardFilename}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground/75">Empty</span>
              )}
            </div>
            {desktopWhiteboardFilename ? (
              <Button
                type="button"
                variant="ghost"
                size="compact"
                onClick={() => desktopWhiteboardRef.current?.exportCanvas()}
                aria-label={desktopExportLabel}
                title={desktopExportLabel}
                className="relative shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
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
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <WhiteboardView
              ref={desktopWhiteboardRef}
              whiteboard={post.whiteboard}
              postTitle={post.title}
              postSlug={post.slug}
              mentions={post.mentions}
              onWhiteboardActivated={setDesktopActivatedFilename}
              onExportStateChange={setDesktopExportState}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
