import type { WhiteboardData } from "@/lib/types";

export interface WhiteboardViewProps {
  whiteboard: WhiteboardData | null;
  postTitle?: string;
}

/**
 * Swap-in boundary for Quipu's upcoming shared whiteboard component.
 * Receives the parsed JSON Canvas 1.0 payload when a post links a `.canvas` file,
 * or `null` when the post has no associated whiteboard.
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
    <section
      aria-label={postTitle ? `Whiteboard for ${postTitle}` : "Whiteboard"}
      className="garden-board-grid flex h-full w-full items-center justify-center p-6"
    >
      <div className="flex max-w-sm flex-col items-center gap-1.5 text-center">
        <p className="text-sm font-medium text-foreground">Whiteboard</p>
        <p className="font-mono text-xs text-muted-foreground">
          {whiteboard.filename}
        </p>
        <p className="text-xs text-muted-foreground/80">
          {whiteboard.nodeCount} {whiteboard.nodeCount === 1 ? "node" : "nodes"} ·{" "}
          {whiteboard.edgeCount} {whiteboard.edgeCount === 1 ? "edge" : "edges"}
        </p>
        <p className="mt-2 text-xs text-muted-foreground/70">
          Quipu Whiteboard component placeholder
        </p>
      </div>
    </section>
  );
}
