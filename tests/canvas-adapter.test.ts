import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { applyBoardEdit, computeGroupFrame, type BoardScene } from "@quipu/ui";
import { partitionGroupSelection } from "@quipu/ui/engine/board-group-geometry";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  mapCanvasColorToCardColor,
  mapCardColorToCanvasPreset,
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
  assert.equal(sidebar?.kind, "text");
  assert.equal(sidebar?.title, undefined);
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

  assert.equal(scene.cards.length, 5);
  assert.equal(scene.groups.length, 1);
  assert.equal(scene.groups[0]?.name, "Reading Flow");
  assert.deepEqual(scene.groups[0]?.nodeIds, ["rf-1", "rf-2", "rf-3"]);
});

test("maps JSON Canvas 1.0 presets, hex colors, reverse Quipu presets, and edge defaults", () => {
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

  assert.equal(mapCardColorToCanvasPreset("rose"), "1");
  assert.equal(mapCardColorToCanvasPreset("amber"), "3");
  assert.equal(mapCardColorToCanvasPreset("green"), "4");
  assert.equal(mapCardColorToCanvasPreset("blue"), "5");
  assert.equal(mapCardColorToCanvasPreset("default"), undefined);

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

  assert.equal(JSON.stringify(original), snapshot);
  const json = serializeJsonCanvas(connected);
  assert.ok(json.endsWith("\n"));
  assert.deepEqual(JSON.parse(json), connected);
});

test("applyBoardEditToCanvas losslessly syncs full editing: edges, groups, text cards, resize, recolor, and delete-selection", () => {
  const base: JsonCanvasDocument = {
    nodes: [
      { id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: "Alpha", color: "#7c3aed" },
      { id: "n2", type: "text", x: 300, y: 0, width: 200, height: 100, text: "Beta" },
    ],
    edges: [
      { id: "e1", fromNode: "n1", fromSide: "right", toNode: "n2", toSide: "left" },
    ],
  };

  // Edge update (color -> "4", label, arrow -> "both") & reconnect
  let doc = applyBoardEditToCanvas(base, {
    type: "update-edge",
    id: "e1",
    patch: { color: "green", label: "supports", arrow: "both" },
  });
  assert.deepEqual(doc.edges[0], {
    id: "e1",
    fromNode: "n1",
    fromSide: "right",
    toNode: "n2",
    toSide: "left",
    label: "supports",
    color: "4",
    fromEnd: "arrow",
    toEnd: "arrow",
  });

  // Reset edge color to default omits color
  doc = applyBoardEditToCanvas(doc, {
    type: "update-edge",
    id: "e1",
    patch: { color: "default", arrow: "none", label: "" },
  });
  assert.equal("color" in doc.edges[0]!, false);
  assert.equal("label" in doc.edges[0]!, false);
  assert.equal(doc.edges[0]!.fromEnd, undefined);
  assert.equal(doc.edges[0]!.toEnd, "none");

  doc = applyBoardEditToCanvas(doc, {
    type: "reconnect-edge",
    id: "e1",
    source: "n2",
    sourceSide: "bottom",
    target: "n1",
    targetSide: "top",
  });
  assert.equal(doc.edges[0]!.fromNode, "n2");
  assert.equal(doc.edges[0]!.toNode, "n1");
  assert.equal(doc.edges[0]!.toEnd, "none");

  // Create group, rename, recolor, resize, move-selection
  doc = applyBoardEditToCanvas(doc, {
    type: "create-group",
    group: { id: "g1", name: "Group 1", nodeIds: ["n1", "n2"], x: -20, y: -20, width: 540, height: 140 },
  });
  doc = applyBoardEditToCanvas(doc, { type: "rename-group", id: "g1", name: "Cluster" });
  doc = applyBoardEditToCanvas(doc, { type: "recolor-group", id: "g1", color: "blue" });
  doc = applyBoardEditToCanvas(doc, { type: "resize-group", id: "g1", x: -30, y: -30, width: 600, height: 180 });
  const grp = doc.nodes.find((n) => n.id === "g1");
  assert.deepEqual(grp, {
    id: "g1",
    type: "group",
    x: -30,
    y: -30,
    width: 600,
    height: 180,
    label: "Cluster",
    color: "5",
  });

  // Batch move selection moves cards + group together while preserving n1's untouched hex color
  doc = applyBoardEditToCanvas(doc, {
    type: "move-selection",
    cards: [
      { id: "n1", x: 10.4, y: 10.6 },
      { id: "n2", x: 310.2, y: 10.6 },
    ],
    groups: [{ id: "g1", x: -20, y: -20, width: 600, height: 180 }],
  });
  assert.equal(doc.nodes[0]!.x, 10);
  assert.equal(doc.nodes[0]!.color, "#7c3aed");

  // Create text card, update content, resize, recolor
  doc = applyBoardEditToCanvas(doc, {
    type: "create-card",
    card: { id: "t1", kind: "text", x: 600, y: 50, width: 320, height: 96, content: "" },
  });
  doc = applyBoardEditToCanvas(doc, {
    type: "update-card-content",
    id: "t1",
    content: "# Idea",
  });
  doc = applyBoardEditToCanvas(doc, {
    type: "resize-card",
    id: "t1",
    x: 600,
    y: 50,
    width: 380,
    height: 140,
  });
  doc = applyBoardEditToCanvas(doc, {
    type: "recolor-cards",
    ids: ["t1", "n2"],
    color: "amber",
  });
  assert.deepEqual(doc.nodes.find((n) => n.id === "t1"), {
    id: "t1",
    type: "text",
    x: 600,
    y: 50,
    width: 380,
    height: 140,
    text: "# Idea",
    color: "3",
  });
  assert.equal(doc.nodes.find((n) => n.id === "n2")?.color, "3");
  assert.equal(doc.nodes.find((n) => n.id === "n1")?.color, "#7c3aed");

  // Ungroup removes g1 while keeping cards intact
  doc = applyBoardEditToCanvas(doc, { type: "ungroup", ids: ["g1"] });
  assert.equal(doc.nodes.some((n) => n.id === "g1"), false);
  assert.equal(doc.nodes.length, 3);

  // Delete selection drops card + incident edge atomically
  doc = applyBoardEditToCanvas(doc, {
    type: "delete-selection",
    cardIds: ["n1"],
  });
  assert.deepEqual(
    doc.nodes.map((n) => n.id),
    ["n2", "t1"],
  );
  assert.equal(doc.edges.length, 0);
});

test("creating an outer group around a selected group preserves the inner group in BoardScene and JSON Canvas", () => {
  const baseCanvas: JsonCanvasDocument = {
    nodes: [
      { id: "c1", type: "text", x: 100, y: 100, width: 120, height: 80, text: "One" },
      { id: "c2", type: "text", x: 260, y: 100, width: 120, height: 80, text: "Two" },
      { id: "ext", type: "text", x: 520, y: 100, width: 120, height: 80, text: "Outside" },
      { id: "g1", type: "group", x: 80, y: 80, width: 320, height: 120, label: "Inner", color: "5" },
    ],
    edges: [
      { id: "ge", fromNode: "g1", fromSide: "right", toNode: "ext", toSide: "left" },
    ],
  };

  const scene: BoardScene = canvasToBoardScene(baseCanvas);
  const partition = partitionGroupSelection(scene.groups, ["c1", "c2", "ext"], ["g1"]);
  assert.deepEqual(partition.rootGroupIds, ["g1"]);
  assert.deepEqual(partition.directCardIds, ["ext"]);

  const outerFrame = computeGroupFrame(
    scene.cards,
    [...partition.directCardIds, ...partition.protectedCardIds],
    scene.groups,
    partition.protectedGroupIds,
  )!;
  const edit = {
    type: "create-group" as const,
    group: { id: "outer", name: "Outer", nodeIds: partition.directCardIds, ...outerFrame },
  };

  const nextScene = applyBoardEdit(scene, edit);
  const nextCanvas = applyBoardEditToCanvas(baseCanvas, edit);

  assert.deepEqual(nextScene.groups.map((g) => g.id), ["g1", "outer"]);
  assert.deepEqual(nextScene.groups.find((g) => g.id === "g1")?.nodeIds, ["c1", "c2"]);
  assert.deepEqual(nextScene.groups.find((g) => g.id === "outer")?.nodeIds, ["ext"]);
  assert.equal(nextScene.edges.length, 1);

  assert.deepEqual(
    nextCanvas.nodes.filter((n) => n.type === "group").map((n) => n.id),
    ["g1", "outer"],
  );
  assert.equal(nextCanvas.nodes.find((n) => n.id === "g1")?.label, "Inner");
  assert.equal(nextCanvas.nodes.find((n) => n.id === "g1")?.color, "5");
  assert.equal(nextCanvas.edges.length, 1);
});
