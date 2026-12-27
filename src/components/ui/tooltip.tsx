"use client";

import * as React from "react";
import { createPortal } from "react-dom";

export interface AppTooltipProps {
  content?: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  sideOffset?: number;
  disabled?: boolean;
  children: React.ReactElement;
}

interface TooltipCoords {
  left: number;
  top: number;
}

const VIEWPORT_MARGIN = 8;

function computeTooltipCoords(
  trigger: DOMRect,
  tip: { width: number; height: number },
  side: "top" | "right" | "bottom" | "left",
  sideOffset: number,
): TooltipCoords {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = trigger.left + trigger.width / 2 - tip.width / 2;
  let top = trigger.top - tip.height - sideOffset;

  if (side === "bottom") {
    top = trigger.bottom + sideOffset;
  } else if (side === "left") {
    left = trigger.left - tip.width - sideOffset;
    top = trigger.top + trigger.height / 2 - tip.height / 2;
  } else if (side === "right") {
    left = trigger.right + sideOffset;
    top = trigger.top + trigger.height / 2 - tip.height / 2;
  } else if (top < VIEWPORT_MARGIN) {
    top = trigger.bottom + sideOffset;
  }

  return {
    left: Math.max(
      VIEWPORT_MARGIN,
      Math.min(left, Math.max(VIEWPORT_MARGIN, vw - tip.width - VIEWPORT_MARGIN)),
    ),
    top: Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, Math.max(VIEWPORT_MARGIN, vh - tip.height - VIEWPORT_MARGIN)),
    ),
  };
}

export function AppTooltip({
  content,
  side = "top",
  sideOffset = 6,
  disabled = false,
  children,
}: AppTooltipProps) {
  const wrapperRef = React.useRef<HTMLSpanElement>(null);
  const tipRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<TooltipCoords | null>(null);
  const tooltipId = React.useId();

  React.useEffect(() => {
    if (disabled || !content) {
      setOpen(false);
    }
  }, [disabled, content]);

  React.useLayoutEffect(() => {
    if (!open || !wrapperRef.current || !tipRef.current) {
      setCoords(null);
      return;
    }
    const triggerRect = wrapperRef.current.getBoundingClientRect();
    const tipEl = tipRef.current;
    setCoords(
      computeTooltipCoords(
        triggerRect,
        { width: tipEl.offsetWidth, height: tipEl.offsetHeight },
        side,
        sideOffset,
      ),
    );
  }, [open, side, sideOffset, content]);

  React.useEffect(() => {
    if (!open) return;
    const hide = () => setOpen(false);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  if (!content || disabled) return children;

  return (
    <span
      ref={wrapperRef}
      className="inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={() => setOpen(false)}
      onPointerDownCapture={() => setOpen(false)}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={tipRef}
              id={tooltipId}
              role="tooltip"
              className="pointer-events-none fixed z-[60] max-w-xs whitespace-nowrap rounded-md bg-foreground px-2.5 py-1 text-xs text-background shadow-sm"
              style={{
                left: coords?.left ?? 0,
                top: coords?.top ?? 0,
                visibility: coords ? "visible" : "hidden",
              }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
