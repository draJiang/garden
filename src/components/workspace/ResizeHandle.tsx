"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ResizeHandleProps {
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  keyboardStep: number;
  onDragStart?: () => number;
  onDragMove: (clientX: number, startValue: number, deltaX: number) => void;
  onStep: (nextValue: number) => void;
  onReset: () => void;
  className?: string;
}

/**
 * Quipu-inspired vertical divider handle: 1px hairline with a wider hit area,
 * cobalt selection highlight on hover/drag/focus, keyboard stepping, and double-click reset.
 */
export function ResizeHandle({
  ariaLabel,
  value,
  min,
  max,
  keyboardStep,
  onDragStart,
  onDragMove,
  onStep,
  onReset,
  className,
}: ResizeHandleProps) {
  const [hovered, setHovered] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const latest = React.useRef({ value, onDragStart, onDragMove });
  latest.current = { value, onDragStart, onDragMove };

  const beginDrag = (handleEl: HTMLElement, startClientX: number, pointerId?: number) => {
    const startValue = latest.current.onDragStart
      ? latest.current.onDragStart()
      : latest.current.value;
    setDragging(true);
    window.getSelection()?.removeAllRanges();
    const root = document.documentElement;
    root.setAttribute("data-resizing-panes", "");

    if (pointerId !== undefined) {
      try {
        handleEl.setPointerCapture(pointerId);
      } catch {
        // Ignore synthetic pointers.
      }
    }

    const blockSelect = (event: Event) => event.preventDefault();
    const onMove = (clientX: number) => {
      latest.current.onDragMove(clientX, startValue, clientX - startClientX);
    };
    const onMouseMove = (event: MouseEvent) => onMove(event.clientX);
    const onPointerMove = (event: PointerEvent) => onMove(event.clientX);

    let finished = false;
    const end = () => {
      if (finished) return;
      finished = true;
      setDragging(false);
      root.removeAttribute("data-resizing-panes");
      if (pointerId !== undefined) {
        try {
          if (handleEl.hasPointerCapture(pointerId)) {
            handleEl.releasePointerCapture(pointerId);
          }
        } catch {
          // Capture already released.
        }
      }
      document.removeEventListener("selectstart", blockSelect, true);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", end);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
    };

    document.addEventListener("selectstart", blockSelect, true);
    if (pointerId === undefined) {
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", end);
    } else {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    }
    window.addEventListener("blur", end);
  };

  const active = hovered || dragging;

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        if (!dragging) setHovered(false);
      }}
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        beginDrag(event.currentTarget, event.clientX);
      }}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        beginDrag(event.currentTarget, event.clientX, event.pointerId);
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        onReset();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onStep(Math.max(min, value - keyboardStep));
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          onStep(Math.min(max, value + keyboardStep));
        } else if (event.key === "Home") {
          event.preventDefault();
          onReset();
        }
      }}
      className={cn(
        "group relative z-20 w-px shrink-0 cursor-col-resize touch-none select-none bg-border focus-visible:outline-none",
        className,
      )}
    >
      <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-y-0 -left-[0.5px] w-[2px] transition-colors group-focus-visible:bg-board-selection",
          active ? "bg-board-selection" : "bg-transparent",
        )}
      />
    </div>
  );
}
