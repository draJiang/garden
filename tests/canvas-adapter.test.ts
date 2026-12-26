import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  mapCanvasColorToCardColor,
  serializeJsonCanvas,
} from "../src/lib/canvas-adapter.ts";
import type { JsonCanvasDocument } from "../src/lib/types.ts";

function loadSampleCanvas(filename: string): JsonCanvasDocument {
  const filePath = path.resolve(
    process.cwd(),
    "content",
    "whiteboards",
    filename,
  );
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as JsonCanvasDocument;
}

test("converts garden-architecture.canvas accurately into BoardScene", () => {
  const canvas = loadSampleCanvas("garden-architecture.canvas");
  const scene = canvasToBoardScene(canvas);

  assert.equal(scene.cards.length, 5);
  assert.equal(scene.groups.length, 0);
  assert.equal(scene.edges.length, 4);

  const sidebar = scene.cards.find((c) => c.id === "node-sidebar");
  assert.equal(sidebar?.kind, "note");
  assert.match(sidebar?.content ?? "", /Sidebar/);

  const fileCard = scene.cards.find((c) => c.id === "node-content");
  assert.equal(fileCard?.kind, "custom");
  assert.deepEqual(fileCard?.data, {
    canvasType: "file",
    file: "content/posts/*.md",
  });

  const colored = scene.cards.find((c) => c.id === "node-quipu");
  assert.equal(colored?.color, "green");

  const edge1 = scene.edges.find((e) => e.id === "edge-1");
  assert.deepEqual(edge1, {
    id: "edge-1",
    source: "node-sidebar",
    sourceSide: "right",
    target: "node-article",
    targetSide: "left",
    arrow: "target",
    label: "selects",
  });
});

test("converts reading-flow.canvas groups and computes contained nodeIds", () => {
  const canvas = loadSampleCanvas("reading-flow.canvas");
  const scene = canvasToBoardScene(canvas);

  assert.equal(scene.cards.length, 3);
  assert.equal(scene.groups.length, 1);
  assert.equal(scene.groups[0]?.name, "Reading Flow");
  assert.deepEqual(scene.groups[0]?.nodeIds, ["rf-1", "rf-2", "rf-3"]);
});

test("maps JSON Canvas 1.0 presets, hex colors, and edge defaults", () => {
  assert.equal(mapCanvasColorToCardColor("1"), "rose");
  assert.equal(mapCanvasColorToCardColor("2"), "amber");
  assert.equal(mapCanvasColorToCardColor("3"), "amber");
  assert.equal(mapCanvasColorToCardColor("4"), "green");
  assert.equal(mapCanvasColorToCardColor("5"), "blue");
  assert.equal(mapCanvasColorToCardColor("6"), "rose");
  assert.equal(mapCanvasColorToCardColor("#2563eb"), "blue");
  assert.equal(mapCanvasColorToCardColor("#16a34a"), "green");
  assert.equal(mapCanvasColorToCardColor("#f59e0b"), "amber");
  assert.equal(mapCanvasColorToCardColor("#e11d48"), "rose");
  assert.equal(mapCanvasColorToCardColor("#808080"), "default");

  const doc: JsonCanvasDocument = {
    nodes: [
      { id: "a", type: "text", x: 0, y: 0, width: 100, height: 80, text: "A" },
      {
        id: "b",
        type: "link",
        x: 220,
        y: 0,
        width: 120,
        height: 80,
        url: "https://jsoncanvas.org/spec/1.0/",
      },
    ],
    edges: [
      { id: "e-default", fromNode: "a", toNode: "b" },
      {
        id: "e-both",
        fromNode: "b",
        fromSide: "bottom",
        fromEnd: "arrow",
        toNode: "a",
        toSide: "bottom",
        toEnd: "arrow",
      },
      {
        id: "e-none",
        fromNode: "a",
        fromSide: "top",
        toNode: "b",
        toSide: "top",
        toEnd: "none",
      },
    ],
  };

  const scene = canvasToBoardScene(doc);
  assert.equal(scene.cards[1]?.kind, "custom");
  assert.equal(scene.cards[1]?.title, "jsoncanvas.org");

  assert.equal(scene.edges[0]?.sourceSide, "right");
  assert.equal(scene.edges[0]?.targetSide, "left");
  assert.equal(scene.edges[0]?.arrow, "target");
  assert.equal(scene.edges[1]?.arrow, "both");
  assert.equal(scene.edges[2]?.arrow, "none");
});

test("applyBoardEditToCanvas patches move, clone, and connect losslessly", () => {
  const original: JsonCanvasDocument = {
    version: "1.0",
    nodes: [
      {
        id: "n1",
        type: "file",
        x: 10,
        y: 20,
        width: 240,
        height: 100,
        file: "notes/idea.md",
        subpath: "#Summary",
        color: "#7c3aed",
        customMeta: { pinned: true },
      },
      {
        id: "n2",
        type: "text",
        x: 340,
        y: 20,
        width: 200,
        height: 100,
        color: "6",
        text: "Target",
      },
      {
        id: "g1",
        type: "group",
        x: 0,
        y: 0,
        width: 600,
        height: 200,
        label: "Cluster",
        background: "bg.png",
        backgroundStyle: "cover",
      },
    ],
    edges: [],
  };

  const snapshot = JSON.stringify(original);

  const moved = applyBoardEditToCanvas(original, {
    type: "move",
    id: "n1",
    x: 42.6,
    y: -15.2,
  });
  assert.equal(moved.nodes[0]?.x, 43);
  assert.equal(moved.nodes[0]?.y, -15);
  assert.equal(moved.nodes[0]?.file, "notes/idea.md");
  assert.equal(moved.nodes[0]?.subpath, "#Summary");
  assert.equal(moved.nodes[0]?.color, "#7c3aed");
  assert.deepEqual(moved.nodes[0]?.customMeta, { pinned: true });
  assert.equal(moved.nodes[2]?.background, "bg.png");
  assert.equal(moved.version, "1.0");

  const cloned = applyBoardEditToCanvas(moved, {
    type: "clone",
    id: "n1",
    newId: "n1-copy",
    x: 120.4,
    y: 180.7,
  });
  assert.equal(cloned.nodes.length, 4);
  assert.deepEqual(cloned.nodes[3], {
    ...moved.nodes[0],
    id: "n1-copy",
    x: 120,
    y: 181,
  });

  const connected = applyBoardEditToCanvas(cloned, {
    type: "connect",
    edge: {
      id: "e-new",
      source: "n1-copy",
      sourceSide: "right",
      target: "n2",
      targetSide: "left",
      arrow: "target",
    },
  });
  assert.equal(connected.edges.length, 1);
  assert.deepEqual(connected.edges[0], {
    id: "e-new",
    fromNode: "n1-copy",
    fromSide: "right",
    toNode: "n2",
    toSide: "left",
  });

  // Original document must remain untouched.
  assert.equal(JSON.stringify(original), snapshot);
  // Serialized output is valid JSON ending with a newline.
  const json = serializeJsonCanvas(connected);
  assert.ok(json.endsWith("\n"));
  assert.deepEqual(JSON.parse(json), connected);
});
