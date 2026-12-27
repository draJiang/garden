"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Copy, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppTooltip } from "@/components/ui/tooltip";
import {
  placeSelectionToolbar,
  type ProjectedSelectionRect,
} from "@/lib/article-highlights";

export interface ArticleSelectionToolbarProps {
  getBounds: () => ProjectedSelectionRect | undefined;
  viewport: HTMLElement | null;
  text: string;
  selectionKey: string;
  onAddToBoard: () => void;
  onDismiss: () => void;
}

export function ArticleSelectionToolbar({
  getBounds,
  viewport,
  text,
  selectionKey,
  onAddToBoard,
  onDismiss,
}: ArticleSelectionToolbarProps) {
  const boundsRef = React.useRef(getBounds);
  boundsRef.current = getBounds;
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const [position, setPosition] = React.useState<{ left: number; top: number }>();
  const [copying, setCopying] = React.useState(false);
  const [copyError, setCopyError] = React.useState("");
  const prevKeyRef = React.useRef(selectionKey);

  React.useLayoutEffect(() => {
    if (prevKeyRef.current === selectionKey) return;
    prevKeyRef.current = selectionKey;
    setCopying(false);
    setCopyError("");
  }, [selectionKey]);

  React.useLayoutEffect(() => {
    let animation = 0;
    const update = () => {
      const selection = boundsRef.current();
      const bounds = viewport?.getBoundingClientRect();
      const element = toolbarRef.current;
      if (selection && bounds && element) {
        const placed = placeSelectionToolbar({
          selection,
          width: element.offsetWidth,
          height: element.offsetHeight,
          bounds: {
            left: bounds.left,
            right: bounds.right,
            top: bounds.top,
            bottom: bounds.bottom,
          },
          screen: { width: window.innerWidth, height: window.innerHeight },
        });
        setPosition((old) =>
          !placed
            ? undefined
            : old?.left === placed.left && old?.top === placed.top
              ? old
              : placed,
        );
      } else {
        setPosition(undefined);
      }
      animation = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(animation);
  }, [viewport, selectionKey]);

  React.useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !toolbarRef.current?.contains(event.target)
      ) {
        onDismiss();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      }
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [onDismiss]);

  const handleCopy = () => {
    setCopying(true);
    setCopyError("");
    const write =
      typeof navigator !== "undefined" && navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(text)
        : Promise.reject(new Error("Clipboard unavailable"));
    void write
      .then(
        () => onDismiss(),
        () =>
          setCopyError(
            "Copy failed. Please retry or use the system copy shortcut.",
          ),
      )
      .finally(() => setCopying(false));
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Selection toolbar"
      className="selection-toolbar fixed z-50 flex items-center gap-0.5 whitespace-nowrap rounded-md border border-border bg-popover p-0.5 text-popover-foreground shadow-md"
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        visibility: position ? "visible" : "hidden",
      }}
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
    >
      <AppTooltip content="Copy" disabled={copying}>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          className="rounded-sm"
          aria-label="Copy"
          disabled={copying}
          onClick={handleCopy}
        >
          <Copy className="size-3.5 shrink-0" aria-hidden="true" />
        </Button>
      </AppTooltip>
      <AppTooltip content="Highlight and add to board">
        <Button
          type="button"
          variant="ghost"
          size="compact"
          className="gap-1.5 rounded-sm px-2 text-xs font-medium"
          aria-label="Add to board"
          onClick={onAddToBoard}
        >
          <SquarePlus className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Add to board</span>
        </Button>
      </AppTooltip>
      {copyError ? (
        <span
          role="alert"
          className="absolute left-0 top-full mt-1 whitespace-normal rounded-md border border-border bg-popover p-2 text-xs text-destructive shadow-sm"
        >
          {copyError}
        </span>
      ) : null}
    </div>,
    document.body,
  );
}
