import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  serializeJsonCanvas,
} from "../src/lib/canvas-adapter.ts";
import {
  clearStoredWhiteboard,
  getWhiteboardStorageKey,
  isValidJsonCanvasDocument,
  loadStoredWhiteboard,
  loadStoredWhiteboardState,
  parseStoredWhiteboard,
  parseStoredWhiteboardState,
  saveStoredWhiteboard,
  type StorageLike,
} from "../src/lib/whiteboard-storage.ts";
import type { JsonCanvasDocument } from "../src/lib/types.ts";

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function loadSampleCanvas(filename: string): JsonCanvasDocument {
  const filePath = path.resolve(
    process.cwd(),
    "content",
    "whiteboards",
    filename,
  );
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as JsonCanvasDocument;
}

test("saves, loads, and clears edited JSON Canvas documents losslessly", () => {
  const storage = createMemoryStorage();
  const original = loadSampleCanvas("garden-architecture.canvas");
  const moved = applyBoardEditToCanvas(original, {
    type: "move",
    id: "node-sidebar",
    x: 120,
    y: 260,
  });
  const created = applyBoardEditToCanvas(moved, {
    type: "create-card",
    card: {
      id: "node-local-note",
      kind: "text",
      x: 420,
      y: 380,
      width: 240,
      height: 110,
      content: "Saved in browser",
      color: "blue",
    },
  });

  const saved = saveStoredWhiteboard("garden-architecture.canvas", created, {
    storage,
    now: 1700000000000,
  });
  assert.equal(saved, true);

  const key = getWhiteboardStorageKey("garden-architecture.canvas");
  assert.equal(key, "garden:whiteboard:v1:garden-architecture.canvas");
  assert.ok(storage.store.has(key));

  const restored = loadStoredWhiteboard("garden-architecture.canvas", storage);
  assert.deepEqual(restored, created);
  assert.equal(
    serializeJsonCanvas(restored!),
    serializeJsonCanvas(created),
  );

  // Restored canvas projects cleanly back into BoardScene.
  const scene = canvasToBoardScene(restored!);
  const restoredCard = scene.cards.find((c) => c.id === "node-local-note");
  assert.equal(restoredCard?.content, "Saved in browser");
  assert.equal(restoredCard?.color, "blue");

  const cleared = clearStoredWhiteboard("garden-architecture.canvas", {
    storage,
  });
  assert.equal(cleared, true);
  assert.equal(storage.store.has(key), false);
  assert.equal(
    loadStoredWhiteboard("garden-architecture.canvas", storage),
    null,
  );
});

test("isolates stored drafts by whiteboard filename and supports empty boards", () => {
  const storage = createMemoryStorage();
  const emptyBoard: JsonCanvasDocument = { nodes: [], edges: [] };
  const sample = loadSampleCanvas("reading-flow.canvas");

  assert.equal(isValidJsonCanvasDocument(emptyBoard), true);
  assert.equal(
    saveStoredWhiteboard("garden-architecture.canvas", emptyBoard, { storage }),
    true,
  );
  assert.equal(
    saveStoredWhiteboard("reading-flow.canvas", sample, { storage }),
    true,
  );

  assert.deepEqual(
    loadStoredWhiteboard("garden-architecture.canvas", storage),
    emptyBoard,
  );
  assert.deepEqual(
    loadStoredWhiteboard("reading-flow.canvas", storage),
    sample,
  );
});

test("rejects corrupted, wrong-version, or structurally invalid stored payloads", () => {
  assert.equal(parseStoredWhiteboard(null), null);
  assert.equal(parseStoredWhiteboard(""), null);
  assert.equal(parseStoredWhiteboard("{broken json"), null);
  assert.equal(parseStoredWhiteboard("[]"), null);
  assert.equal(
    parseStoredWhiteboard(JSON.stringify({ version: 2, canvas: { nodes: [], edges: [] } })),
    null,
  );
  assert.equal(
    parseStoredWhiteboard(JSON.stringify({ version: 1, canvas: { nodes: "bad", edges: [] } })),
    null,
  );
  assert.equal(
    parseStoredWhiteboard(
      JSON.stringify({
        version: 1,
        canvas: {
          nodes: [{ id: "a", type: "unknown", x: 0, y: 0, width: 100, height: 80 }],
          edges: [],
        },
      }),
    ),
    null,
  );
  assert.equal(
    parseStoredWhiteboard(
      JSON.stringify({
        version: 1,
        canvas: {
          nodes: [{ id: "a", type: "text", x: 0, y: 0, width: 0, height: 80 }],
          edges: [],
        },
      }),
    ),
    null,
  );
  assert.equal(
    parseStoredWhiteboard(
      JSON.stringify({
        version: 1,
        canvas: {
          nodes: [],
          edges: [{ id: "", fromNode: "a", toNode: "b" }],
        },
      }),
    ),
    null,
  );
});

test("handles storage access or quota errors without throwing", () => {
  const failingStorage: StorageLike = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
    removeItem() {
      throw new Error("SecurityError");
    },
  };

  const doc: JsonCanvasDocument = { nodes: [], edges: [] };
  assert.equal(loadStoredWhiteboard("board.canvas", failingStorage), null);
  assert.equal(
    saveStoredWhiteboard("board.canvas", doc, { storage: failingStorage }),
    false,
  );
  assert.equal(
    clearStoredWhiteboard("board.canvas", { storage: failingStorage }),
    false,
  );
});

test("persists and validates optional fileOverrides alongside canvas state", () => {
  const storage = createMemoryStorage();
  const sample = loadSampleCanvas("reading-flow.canvas");
  const overrides = {
    "notes/spatial-anchoring.md": "---\ntitle: Spatial Anchoring\n---\n\nEdited locally\n",
  };

  assert.equal(
    saveStoredWhiteboard("reading-flow.canvas", sample, {
      storage,
      fileOverrides: overrides,
      now: 1700000000123,
    }),
    true,
  );

  const restoredState = loadStoredWhiteboardState("reading-flow.canvas", storage);
  assert.ok(restoredState);
  assert.deepEqual(restoredState.canvas, sample);
  assert.deepEqual(restoredState.fileOverrides, overrides);

  // Backwards compatibility: legacy v1 records without fileOverrides load with empty overrides
  const legacyRaw = JSON.stringify({
    version: 1,
    canvas: sample,
    updatedAt: 1700000000000,
  });
  const legacyState = parseStoredWhiteboardState(legacyRaw);
  assert.ok(legacyState);
  assert.deepEqual(legacyState.fileOverrides, {});

  // Rejects malformed fileOverrides shapes
  assert.equal(
    parseStoredWhiteboardState(
      JSON.stringify({
        version: 1,
        canvas: sample,
        fileOverrides: { "notes/a.md": 123 },
      }),
    ),
    null,
  );
  assert.equal(
    parseStoredWhiteboardState(
      JSON.stringify({
        version: 1,
        canvas: sample,
        fileOverrides: ["bad"],
      }),
    ),
    null,
  );
});

