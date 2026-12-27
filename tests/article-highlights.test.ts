import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  applyFileOverridesToCatalog,
  parseHighlightMarkdown,
  updateHighlightRawMarkdown,
} from "../src/lib/mentions.ts";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  createMentionCardId,
  findCardIdForMention,
  findCardIdsForMention,
  mentionTargetToCard,
  reconcileBoardSceneWithMentions,
} from "../src/lib/canvas-adapter.ts";
import {
  buildCanvasExportPayload,
  planCanvasExport,
} from "../src/lib/canvas-export.ts";
import {
  DEFAULT_HIGHLIGHT_COLOR,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_PALETTE,
  highlightBarColor,
  highlightColorLabel,
  highlightColorOf,
  highlightMarkerInk,
  isHighlightColor,
} from "../src/lib/highlight-color.ts";
import {
  articleHighlightToMentionTarget,
  buildArticleHighlightRelPath,
  clearStoredArticleHighlights,
  dedupeHighlightRects,
  getArticleHighlightsStorageKey,
  loadStoredArticleHighlights,
  mergeArticleHighlightsIntoMentions,
  normalizeArticleHighlightSlug,
  parseStoredArticleHighlights,
  placeHighlightPopover,
  placeSelectionToolbar,
  resolveArticleAnchor,
  saveStoredArticleHighlights,
  sliceContextPrefix,
  sliceContextSuffix,
  type ArticleHighlight,
} from "../src/lib/article-highlights.ts";
import type { JsonCanvasDocument } from "../src/lib/types.ts";
import type { StorageLike } from "../src/lib/whiteboard-storage.ts";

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

function makeRect(
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRectReadOnly {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return {};
    },
  };
}

function inspectZipWithPython(zipBytes: Uint8Array): Record<string, string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "garden-hl-zip-"));
  const zipPath = path.join(tmpDir, "bundle.zip");
  try {
    fs.writeFileSync(zipPath, zipBytes);
    const script = [
      "import json, sys, zipfile",
      "with zipfile.ZipFile(sys.argv[1], 'r') as zf:",
      "  assert zf.testzip() is None",
      "  print(json.dumps({name: zf.read(name).decode('utf-8') for name in zf.namelist()}))",
    ].join("\n");
    const stdout = execFileSync("python3", ["-c", script, zipPath], {
      encoding: "utf8",
    });
    return JSON.parse(stdout) as Record<string, string>;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("highlight color palette supports all four colors and light/dark defaults", () => {
  assert.deepEqual(HIGHLIGHT_COLORS, ["blue", "green", "amber", "rose"]);
  assert.equal(DEFAULT_HIGHLIGHT_COLOR, "amber");

  for (const color of HIGHLIGHT_COLORS) {
    assert.equal(isHighlightColor(color), true);
    assert.equal(highlightColorOf(color), color);
    assert.equal(highlightColorLabel(color), HIGHLIGHT_COLOR_PALETTE[color].label);
  }
  assert.equal(isHighlightColor("default"), false);
  assert.equal(isHighlightColor("purple"), false);
  assert.equal(highlightColorOf(undefined), "amber");

  assert.equal(highlightMarkerInk("amber", "light"), "#f8ebb5");
  assert.equal(highlightMarkerInk("amber", "dark"), "#574315");
  assert.equal(highlightBarColor("amber", "light"), "#f59e0b");
  assert.equal(highlightBarColor("amber", "dark"), "#fbbf24");
  assert.equal(highlightMarkerInk("blue", "light"), "#dceafe");
  assert.equal(highlightBarColor("rose", "dark"), "#fb7185");
});

test("resolveArticleAnchor handles exact offsets, shifted context, unique fallback, ambiguity, and surrogate pairs", () => {
  const full = "Intro alpha beta gamma. Later alpha beta delta.";
  const firstStart = full.indexOf("alpha");
  const exact = "alpha";
  const prefix = sliceContextPrefix(full, firstStart, 6);
  const suffix = sliceContextSuffix(full, firstStart + exact.length, 6);

  assert.deepEqual(
    resolveArticleAnchor(full, {
      startOffset: firstStart,
      endOffset: firstStart + exact.length,
      exact,
      prefix,
      suffix,
    }),
    { start: firstStart, end: firstStart + exact.length },
  );

  // Shifted offsets resolved uniquely via prefix + exact + suffix.
  const shifted = `NEW PREFIX ${full}`;
  assert.deepEqual(
    resolveArticleAnchor(shifted, {
      startOffset: firstStart,
      endOffset: firstStart + exact.length,
      exact,
      prefix,
      suffix,
    }),
    {
      start: shifted.indexOf("Intro alpha") + 6,
      end: shifted.indexOf("Intro alpha") + 11,
    },
  );

  // Unique exact fallback when context changed.
  assert.deepEqual(
    resolveArticleAnchor("Totally rewritten gamma here.", {
      startOffset: 0,
      endOffset: 5,
      exact: "gamma",
      prefix: "stale ",
      suffix: " stale",
    }),
    { start: 18, end: 23 },
  );

  // Ambiguous duplicate without matching context returns undefined.
  assert.equal(
    resolveArticleAnchor("repeat word repeat", {
      startOffset: 5,
      endOffset: 11,
      exact: "repeat",
      prefix: "missing",
      suffix: "missing",
    }),
    undefined,
  );

  // Surrogate pair safe context slicing keeps emoji intact.
  const emojiText = "A😀B target C😀D";
  const targetStart = emojiText.indexOf("target");
  const emojiPrefix = sliceContextPrefix(emojiText, targetStart, 3);
  const emojiSuffix = sliceContextSuffix(emojiText, targetStart + 6, 3);
  assert.equal(emojiPrefix, "😀B ");
  assert.equal(emojiSuffix, " C😀");
});

test("dedupeHighlightRects drops sub-1px, out-of-bounds, and contained duplicate boxes", () => {
  const outer = makeRect(10, 20, 120, 20);
  const inner = makeRect(20, 22, 40, 16);
  const tiny = makeRect(10, 20, 0.5, 20);
  const outside = makeRect(500, 20, 40, 20);
  const second = makeRect(10, 48, 80, 20);

  const deduped = dedupeHighlightRects([outer, inner, tiny, outside, second], {
    width: 300,
    height: 200,
  });

  assert.equal(deduped.length, 2);
  assert.deepEqual(deduped[0], {
    left: 10,
    top: 20,
    width: 120,
    height: 20,
    right: 130,
    bottom: 40,
  });
  assert.deepEqual(deduped[1], {
    left: 10,
    top: 48,
    width: 80,
    height: 20,
    right: 90,
    bottom: 68,
  });
});

test("placeSelectionToolbar and placeHighlightPopover position and flip within viewport bounds", () => {
  const bounds = { left: 200, right: 900, top: 0, bottom: 700 };
  const screen = { width: 1200, height: 700 };

  // Forward selection prefers below-right.
  const fwd = placeSelectionToolbar({
    selection: { left: 400, right: 560, top: 200, bottom: 220, direction: "forward" },
    width: 140,
    height: 36,
    bounds,
    screen,
  });
  assert.deepEqual(fwd, { left: 420, top: 228 });

  // Forward selection near bottom flips above.
  const flipped = placeSelectionToolbar({
    selection: { left: 400, right: 560, top: 660, bottom: 680, direction: "forward" },
    width: 140,
    height: 36,
    bounds,
    screen,
  });
  assert.deepEqual(flipped, { left: 420, top: 616 });

  // Backward selection prefers above-left.
  const bwd = placeSelectionToolbar({
    selection: { left: 202, right: 360, top: 200, bottom: 220, direction: "backward" },
    width: 140,
    height: 36,
    bounds,
    screen,
  });
  assert.deepEqual(bwd, { left: 204, top: 156 });

  // Out-of-viewport selection hides toolbar.
  assert.equal(
    placeSelectionToolbar({
      selection: { left: 400, right: 500, top: 750, bottom: 770 },
      width: 140,
      height: 36,
      bounds,
      screen,
    }),
    undefined,
  );

  // Highlight popover prefers below highlight and clamps horizontally.
  const below = placeHighlightPopover(
    [makeRect(720, 200, 120, 22)],
    { width: 320, height: 180 },
    bounds,
    screen,
  );
  assert.equal(below.placement, "below");
  assert.equal(below.top, 230);
  assert.equal(below.left, 576);

  // Highlight near bottom flips above.
  const above = placeHighlightPopover(
    [makeRect(300, 620, 120, 22)],
    { width: 320, height: 180 },
    bounds,
    screen,
  );
  assert.equal(above.placement, "above");
  assert.equal(above.top, 432);
});

test("storage persists, isolates slugs including About, clears empty lists, rejects corrupt payloads, and handles quota errors", () => {
  const storage = createMemoryStorage();
  const sample: ArticleHighlight = {
    id: "ah-12345678",
    startOffset: 10,
    endOffset: 24,
    exact: "Spatial notes.",
    prefix: "before ",
    suffix: " after",
    color: "blue",
    note: "Remember this",
    createdAt: 1700000000000,
  };

  assert.equal(normalizeArticleHighlightSlug(""), "about");
  assert.equal(
    getArticleHighlightsStorageKey(""),
    "garden:highlights:v1:about",
  );
  assert.equal(
    getArticleHighlightsStorageKey("spatial-reading-notes"),
    "garden:highlights:v1:spatial-reading-notes",
  );

  assert.equal(
    saveStoredArticleHighlights("spatial-reading-notes", [sample], {
      storage,
      now: 1700000000000,
    }),
    true,
  );
  assert.deepEqual(loadStoredArticleHighlights("spatial-reading-notes", storage), [
    sample,
  ]);
  assert.deepEqual(loadStoredArticleHighlights("", storage), []);

  // Saving an empty list removes the storage key.
  assert.equal(
    saveStoredArticleHighlights("spatial-reading-notes", [], { storage }),
    true,
  );
  assert.equal(
    storage.store.has("garden:highlights:v1:spatial-reading-notes"),
    false,
  );

  assert.equal(
    saveStoredArticleHighlights("", [sample], { storage }),
    true,
  );
  assert.equal(clearStoredArticleHighlights("", { storage }), true);
  assert.deepEqual(loadStoredArticleHighlights("", storage), []);

  // Rejects corrupted, wrong-version, and invalid-offset payloads.
  assert.equal(parseStoredArticleHighlights("not-json"), null);
  assert.equal(
    parseStoredArticleHighlights(JSON.stringify({ version: 2, highlights: [] })),
    null,
  );
  assert.equal(
    parseStoredArticleHighlights(
      JSON.stringify({
        version: 1,
        highlights: [{ ...sample, startOffset: 10, endOffset: 5 }],
      }),
    ),
    null,
  );
  assert.equal(
    parseStoredArticleHighlights(
      JSON.stringify({
        version: 1,
        highlights: [{ ...sample, color: "default" }],
      }),
    ),
    null,
  );

  // Handles quota errors safely without throwing.
  const failingStorage: StorageLike = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("quota exceeded");
    },
    removeItem() {
      throw new Error("denied");
    },
  };
  assert.deepEqual(loadStoredArticleHighlights("a", failingStorage), []);
  assert.equal(saveStoredArticleHighlights("a", [sample], { storage: failingStorage }), false);
  assert.equal(clearStoredArticleHighlights("a", { storage: failingStorage }), false);
});

test("bridges article highlights into MentionTargets, reconciles stub cards, and exports valid ZIP bundles", () => {
  const initialHl: ArticleHighlight = {
    id: "ah-abcd1234",
    startOffset: 0,
    endOffset: 28,
    exact: "线性笔记擅长记录过程，但不太擅长展示概念之间的并行关系。",
    prefix: "",
    suffix: "",
    color: "amber",
    note: "",
    createdAt: 1700000000000,
  };
  const relPath = buildArticleHighlightRelPath(
    "spatial-reading-notes",
    initialHl.id,
  );
  assert.equal(relPath, "highlights/spatial-reading-notes/ah-abcd1234.md");

  const target = articleHighlightToMentionTarget(
    initialHl,
    "spatial-reading-notes",
    "Spatial Reading Notes",
  );
  assert.equal(target.kind, "highlight");
  assert.equal(target.source, "Spatial Reading Notes");
  assert.equal(target.quote, initialHl.exact);
  assert.match(target.rawMarkdown ?? "", /source: Spatial Reading Notes/);
  assert.match(target.rawMarkdown ?? "", /color: amber/);

  const cardId = createMentionCardId(target, new Set());
  const card = mentionTargetToCard(target, {
    id: cardId,
    x: 0,
    y: 0,
    width: 340,
    height: 180,
  });
  const canvas: JsonCanvasDocument = applyBoardEditToCanvas(
    { nodes: [], edges: [] },
    { type: "create-card", card },
  );

  // Without article highlights loaded yet, canvas projects to a custom file stub.
  const stubScene = canvasToBoardScene(canvas, {});
  assert.equal(stubScene.cards[0]?.kind, "custom");

  // Reconciling once highlights load hydrates the stub into a highlight card.
  const merged = mergeArticleHighlightsIntoMentions(
    {},
    [initialHl],
    "spatial-reading-notes",
    "Spatial Reading Notes",
  );
  const hydrated = reconcileBoardSceneWithMentions(stubScene, canvas, merged);
  assert.equal(hydrated.cards[0]?.kind, "highlight");
  assert.equal(hydrated.cards[0]?.title, "Spatial Reading Notes");
  assert.equal(hydrated.cards[0]?.quote, initialHl.exact);
  assert.equal(findCardIdForMention(hydrated, target), cardId);
  assert.deepEqual(findCardIdsForMention(hydrated, target), [cardId]);

  // Reconciling again with identical mentions returns the exact same scene reference.
  assert.equal(reconcileBoardSceneWithMentions(hydrated, canvas, merged), hydrated);

  // Updating note & color reconciles the board card and exports clean Markdown in ZIP.
  const updatedHl: ArticleHighlight = {
    ...initialHl,
    color: "blue",
    note: "Added thought on spatial layout.",
  };
  const updatedMerged = mergeArticleHighlightsIntoMentions(
    {},
    [updatedHl],
    "spatial-reading-notes",
    "Spatial Reading Notes",
  );
  const updatedScene = reconcileBoardSceneWithMentions(
    hydrated,
    canvas,
    updatedMerged,
  );
  assert.equal(updatedScene.cards[0]?.content, "Added thought on spatial layout.");

  const plan = planCanvasExport("reading-flow.canvas", canvas, updatedMerged);
  const bundledPath = `reading-flow/${relPath}`;
  assert.equal(plan.kind, "zip");
  assert.deepEqual(
    plan.files.map((f) => f.path),
    [bundledPath],
  );
  const payload = buildCanvasExportPayload(plan, {
    mtime: new Date("2026-11-08T10:30:00Z"),
  });
  const entries = inspectZipWithPython(payload.bytes);
  assert.ok(entries["reading-flow/reading-flow.canvas"]);
  assert.match(entries[bundledPath] ?? "", /color: blue/);
  assert.match(entries[bundledPath] ?? "", /> 线性笔记擅长记录过程/);
  assert.match(entries[bundledPath] ?? "", /Added thought on spatial layout\./);
});

test("updateHighlightRawMarkdown preserves frontmatter and quote while updating or clearing note", () => {
  const originalRaw =
    "---\ntitle: Calm Technology\nsource: Designing Calm Technology\ncolor: green\n---\n\n> Technology should inform and create calm.\n> It should sit in the periphery.\n\nOriginal note.\n";
  const target = parseHighlightMarkdown(
    "> Technology should inform and create calm.\n> It should sit in the periphery.\n\nOriginal note.\n",
    {
      title: "Calm Technology",
      source: "Designing Calm Technology",
      color: "green",
    },
    "highlights/calm-technology.md",
    originalRaw,
  );
  const catalog = { [target.key]: target };

  // Editing the note preserves frontmatter and multi-line blockquote verbatim.
  const editedRaw = updateHighlightRawMarkdown(
    target,
    "Updated thought on periphery.",
    catalog,
  );
  assert.equal(
    editedRaw,
    "---\ntitle: Calm Technology\nsource: Designing Calm Technology\ncolor: green\n---\n\n> Technology should inform and create calm.\n> It should sit in the periphery.\n\nUpdated thought on periphery.\n",
  );

  // Override catalog re-parses the updated note without touching source/quote/color.
  const overridden = applyFileOverridesToCatalog(catalog, {
    [target.relPath]: editedRaw,
  });
  const reparsed = overridden?.[target.key];
  assert.equal(reparsed?.source, "Designing Calm Technology");
  assert.equal(reparsed?.color, "green");
  assert.equal(
    reparsed?.quote,
    "Technology should inform and create calm.\nIt should sit in the periphery.",
  );
  assert.equal(reparsed?.content, "Updated thought on periphery.");

  // Clearing the note leaves frontmatter + quote intact.
  const clearedRaw = updateHighlightRawMarkdown(reparsed!, "   \n  ", overridden);
  assert.equal(
    clearedRaw,
    "---\ntitle: Calm Technology\nsource: Designing Calm Technology\ncolor: green\n---\n\n> Technology should inform and create calm.\n> It should sit in the periphery.\n",
  );

  // Restoring the original note yields byte-identical rawMarkdown.
  const restoredRaw = updateHighlightRawMarkdown(
    reparsed!,
    "Original note.",
    overridden,
  );
  assert.equal(restoredRaw, originalRaw);
});
