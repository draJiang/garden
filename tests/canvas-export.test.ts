import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  createMentionCardId,
  mentionTargetToCard,
} from "../src/lib/canvas-adapter.ts";
import {
  buildCanvasExportPayload,
  formatCanvasExportLabel,
  planCanvasExport,
} from "../src/lib/canvas-export.ts";
import { getPostBySlug, loadAllMentionTargets } from "../src/lib/content.ts";
import {
  applyFileOverridesToCatalog,
  parseNoteMarkdown,
  resolveMentionTarget,
  restoreCardMarkdownMentions,
  rewriteCardMarkdownMentions,
  updateNoteRawMarkdown,
} from "../src/lib/mentions.ts";
import type { JsonCanvasDocument, MentionCatalog } from "../src/lib/types.ts";
import {
  computeCrc32,
  createZipArchive,
  normalizeZipEntryPath,
} from "../src/lib/zip.ts";

function inspectZipWithPython(zipBytes: Uint8Array): {
  badFile: string | null;
  entries: Record<string, { text: string; flagBits: number }>;
} {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "garden-zip-test-"));
  const zipPath = path.join(tmpDir, "bundle.zip");
  try {
    fs.writeFileSync(zipPath, zipBytes);
    const script = [
      "import json, sys, zipfile",
      "with zipfile.ZipFile(sys.argv[1], 'r') as zf:",
      "  bad = zf.testzip()",
      "  entries = {}",
      "  for info in zf.infolist():",
      "    entries[info.filename] = {",
      "      'text': zf.read(info.filename).decode('utf-8'),",
      "      'flagBits': info.flag_bits,",
      "    }",
      "  print(json.dumps({'badFile': bad, 'entries': entries}))",
    ].join("\n");
    const stdout = execFileSync("python3", ["-c", script, zipPath], {
      encoding: "utf8",
    });
    return JSON.parse(stdout) as {
      badFile: string | null;
      entries: Record<string, { text: string; flagBits: number }>;
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("bundles reading-flow.canvas and its referenced Markdown files under a single reading-flow/ folder", () => {
  const post = getPostBySlug("spatial-reading-notes");
  assert.ok(post);
  assert.ok(post.whiteboard);

  const plan = planCanvasExport(
    post.whiteboard.filename,
    post.whiteboard.canvas,
    post.mentions,
  );

  assert.equal(plan.kind, "zip");
  assert.equal(plan.downloadFilename, "reading-flow.zip");
  assert.equal(plan.canvasFilename, "reading-flow.canvas");
  assert.equal(plan.canvasEntryPath, "reading-flow/reading-flow.canvas");
  assert.equal(plan.bundleFolder, "reading-flow");
  assert.deepEqual(
    plan.files.map((f) => f.path),
    [
      "reading-flow/books/How to Take Smart Notes/highlights/slip-box-dialogue.md",
      "reading-flow/notes/spatial-anchoring.md",
    ],
  );
  assert.equal(
    formatCanvasExportLabel(plan, false),
    "Export reading-flow.zip (.canvas + 2 files)",
  );
  assert.equal(
    formatCanvasExportLabel(plan, true),
    "Export edited reading-flow.zip (.canvas + 2 files)",
  );

  const expectedNote = fs.readFileSync(
    path.resolve(process.cwd(), "content/notes/spatial-anchoring.md"),
    "utf8",
  );
  const expectedHighlight = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "content/books/How to Take Smart Notes/highlights/slip-box-dialogue.md",
    ),
    "utf8",
  );

  const payload = buildCanvasExportPayload(plan, {
    mtime: new Date("2026-11-08T10:30:00Z"),
  });
  assert.equal(payload.filename, "reading-flow.zip");
  assert.equal(payload.mimeType, "application/zip");

  const inspected = inspectZipWithPython(payload.bytes);
  assert.equal(inspected.badFile, null);
  assert.deepEqual(Object.keys(inspected.entries).sort(), [
    "reading-flow/books/How to Take Smart Notes/highlights/slip-box-dialogue.md",
    "reading-flow/notes/spatial-anchoring.md",
    "reading-flow/reading-flow.canvas",
  ]);
  assert.equal(
    inspected.entries["reading-flow/notes/spatial-anchoring.md"]?.text,
    expectedNote,
  );
  assert.equal(
    inspected.entries[
      "reading-flow/books/How to Take Smart Notes/highlights/slip-box-dialogue.md"
    ]?.text,
    expectedHighlight,
  );

  const unpackedCanvas = JSON.parse(
    inspected.entries["reading-flow/reading-flow.canvas"]!.text,
  ) as JsonCanvasDocument;
  const noteNode = unpackedCanvas.nodes.find((n) => n.id === "rf-note-anchoring");
  assert.equal(noteNode?.type, "file");
  assert.equal(noteNode?.file, "reading-flow/notes/spatial-anchoring.md");

  const hlNode = unpackedCanvas.nodes.find((n) => n.id === "rf-hl-slipbox");
  assert.equal(hlNode?.type, "file");
  assert.equal(
    hlNode?.file,
    "reading-flow/books/How to Take Smart Notes/highlights/slip-box-dialogue.md",
  );
});

test("exports standalone .canvas when no resolvable file nodes exist (preserving unresolved stubs)", () => {
  const fullCatalog = loadAllMentionTargets();
  const archCanvas = JSON.parse(
    fs.readFileSync(
      path.resolve(
        process.cwd(),
        "content/whiteboards/garden-architecture.canvas",
      ),
      "utf8",
    ),
  ) as JsonCanvasDocument;

  const plan = planCanvasExport(
    "garden-architecture.canvas",
    archCanvas,
    fullCatalog,
  );
  assert.equal(plan.kind, "canvas");
  assert.equal(plan.downloadFilename, "garden-architecture.canvas");
  assert.equal(plan.canvasEntryPath, "garden-architecture.canvas");
  assert.equal(plan.bundleFolder, undefined);
  assert.deepEqual(plan.files, []);
  assert.equal(
    formatCanvasExportLabel(plan, false),
    "Export garden-architecture.canvas",
  );

  const payload = buildCanvasExportPayload(plan);
  assert.equal(payload.filename, "garden-architecture.canvas");
  assert.equal(payload.mimeType, "application/json;charset=utf-8");

  const parsed = JSON.parse(
    new TextDecoder().decode(payload.bytes),
  ) as JsonCanvasDocument;
  const globNode = parsed.nodes.find((n) => n.id === "node-content");
  assert.equal(globNode?.file, "content/posts/*.md");
});

test("tracks inserted mentions, deleted cards, cloned duplicates, path alignment, and intra-bundle wikilinks", () => {
  const post = getPostBySlug("spatial-reading-notes");
  assert.ok(post?.whiteboard);

  const patternTarget = resolveMentionTarget(
    "pattern-language",
    post.mentions,
    "highlight",
  );
  assert.ok(patternTarget);

  // 1. Insert a new Mention card (pattern-language.md references [[notes/spatial-anchoring|Spatial Anchoring]])
  const existingIds = new Set(post.whiteboard.canvas.nodes.map((n) => n.id));
  const newCard = mentionTargetToCard(
    patternTarget,
    {
      id: createMentionCardId(patternTarget, existingIds),
      x: 500,
      y: 200,
      width: 340,
      height: 180,
    },
    post.mentions,
  );
  let canvas = applyBoardEditToCanvas(post.whiteboard.canvas, {
    type: "create-card",
    card: newCard,
  });

  // 2. Delete the original slip-box highlight card
  canvas = applyBoardEditToCanvas(canvas, {
    type: "delete-cards",
    ids: ["rf-hl-slipbox"],
  });

  // 3. Clone the note card so two nodes point to the same file
  canvas = applyBoardEditToCanvas(canvas, {
    type: "clone",
    id: "rf-note-anchoring",
    newId: "rf-note-anchoring-copy",
    x: 600,
    y: 420,
  });

  // 4. Add a shorthand & content/-prefixed file node with subpath and custom extension
  canvas = {
    ...canvas,
    nodes: [
      ...canvas.nodes,
      {
        id: "shorthand-note",
        type: "file",
        file: "./content/notes/canvas-layout-heuristics",
        subpath: "#Rules",
        x: 0,
        y: 500,
        width: 300,
        height: 160,
        customProp: "kept",
      },
    ],
  };

  const plan = planCanvasExport("reading-flow.canvas", canvas, post.mentions);
  assert.equal(plan.kind, "zip");
  assert.deepEqual(
    plan.files.map((f) => f.path),
    [
      "reading-flow/books/The Timeless Way of Building/highlights/pattern-language.md",
      "reading-flow/notes/canvas-layout-heuristics.md",
      "reading-flow/notes/spatial-anchoring.md",
    ],
  );

  const alignedShorthand = plan.canvas.nodes.find(
    (n) => n.id === "shorthand-note",
  );
  assert.equal(
    alignedShorthand?.file,
    "reading-flow/notes/canvas-layout-heuristics.md",
  );
  assert.equal(alignedShorthand?.subpath, "#Rules");
  assert.equal(alignedShorthand?.customProp, "kept");

  // Intra-bundle wikilink to spatial-anchoring is prefixed with reading-flow/,
  // while external frontmatter book link (not in bundle) stays untouched.
  const exportedPattern = plan.files.find((f) =>
    f.path.endsWith("pattern-language.md"),
  );
  assert.ok(exportedPattern);
  assert.match(
    exportedPattern.content,
    /\[\[reading-flow\/notes\/spatial-anchoring\|Spatial Anchoring\]\]/,
  );
  assert.match(
    exportedPattern.content,
    /book: "\[\[books\/The Timeless Way of Building\/The Timeless Way of Building\|The Timeless Way of Building\]\]"/,
  );
});

test("serializes inline edits to file-backed notes, restores wikilinks, and preserves frontmatter & height", () => {
  const post = getPostBySlug("spatial-reading-notes");
  assert.ok(post?.whiteboard);

  const baseNote = resolveMentionTarget(
    "notes/spatial-anchoring",
    post.mentions,
    "note",
  );
  assert.ok(baseNote);
  assert.ok(baseNote.rawMarkdown);

  // Edit 1: update title (with colon requiring YAML quoting) and body with a rewritten mention link + code fence
  const rewrittenBody = rewriteCardMarkdownMentions(
    "Updated body referencing [[notes/canvas-layout-heuristics|Heuristics]], [Section](#intro), and `[[notes/spatial-anchoring]]`.\n\n```md\n[Keep](#note%3Anotes%2Fspatial-anchoring.md)\n```",
    post.mentions,
  );
  assert.match(rewrittenBody, /#note%3Anotes%2Fcanvas-layout-heuristics\.md/);

  const rawAfterEdit1 = updateNoteRawMarkdown(
    baseNote,
    {
      title: "Spatial Anchoring: Revised",
      content: rewrittenBody,
    },
    post.mentions,
  );
  assert.match(rawAfterEdit1, /^---\ntitle: "Spatial Anchoring: Revised"\ncolor: blue\n---\n\n/);
  assert.match(
    rawAfterEdit1,
    /\[\[notes\/canvas-layout-heuristics\|Heuristics\]\]/,
  );
  assert.match(rawAfterEdit1, /\[Section\]\(#intro\)/);
  assert.match(rawAfterEdit1, /`\[\[notes\/spatial-anchoring\]\]`/);
  assert.match(
    rawAfterEdit1,
    /```md\n\[Keep\]\(#note%3Anotes%2Fspatial-anchoring\.md\)\n```/,
  );

  // Edit 2: body-only follow-up edit (title omitted) preserves the updated title from Edit 1
  const catalogAfterEdit1 = applyFileOverridesToCatalog(post.mentions, {
    [baseNote.relPath]: rawAfterEdit1,
  });
  const noteAfterEdit1 = catalogAfterEdit1?.[baseNote.key];
  assert.ok(noteAfterEdit1);
  assert.equal(noteAfterEdit1.title, "Spatial Anchoring: Revised");

  const rawAfterEdit2 = updateNoteRawMarkdown(
    noteAfterEdit1,
    { content: "Second revision body" },
    catalogAfterEdit1,
  );
  assert.equal(
    rawAfterEdit2,
    '---\ntitle: "Spatial Anchoring: Revised"\ncolor: blue\n---\n\nSecond revision body\n',
  );

  // Export bundle contains the edited Markdown under reading-flow/notes/...
  const grownCanvas = applyBoardEditToCanvas(post.whiteboard.canvas, {
    type: "update-card-content",
    id: "rf-note-anchoring",
    content: "Second revision body",
    height: 295,
  });
  const grownNode = grownCanvas.nodes.find((n) => n.id === "rf-note-anchoring");
  assert.equal(grownNode?.type, "file");
  assert.equal(grownNode?.height, 295);

  const plan = planCanvasExport("reading-flow.canvas", grownCanvas, post.mentions, {
    [baseNote.relPath]: rawAfterEdit2,
  });
  const exportedNote = plan.files.find(
    (f) => f.path === "reading-flow/notes/spatial-anchoring.md",
  );
  assert.equal(exportedNote?.content, rawAfterEdit2);

  // Hydrating BoardScene with overridden catalog reflects the edited title & body
  const restoredCatalog = applyFileOverridesToCatalog(post.mentions, {
    [baseNote.relPath]: rawAfterEdit2,
  });
  const restoredScene = canvasToBoardScene(grownCanvas, restoredCatalog);
  const restoredCard = restoredScene.cards.find(
    (c) => c.id === "rf-note-anchoring",
  );
  assert.equal(restoredCard?.title, "Spatial Anchoring: Revised");
  assert.equal(restoredCard?.content, "Second revision body");
});

test("handles H1-only and plain-body notes without injecting unwanted headings", () => {
  const h1Raw = "# Pure Heading\n\nOriginal paragraph\n";
  const h1Note = parseNoteMarkdown(h1Raw, {}, "notes/pure.md", h1Raw);
  assert.equal(
    updateNoteRawMarkdown(h1Note, { content: "Edited paragraph" }),
    "# Pure Heading\n\nEdited paragraph\n",
  );
  assert.equal(
    updateNoteRawMarkdown(h1Note, {
      title: "Renamed Heading",
      content: "Edited paragraph",
    }),
    "# Renamed Heading\n\nEdited paragraph\n",
  );

  const plainRaw = "Just body lines\n";
  const plainNote = parseNoteMarkdown(plainRaw, {}, "notes/plain.md", plainRaw);
  assert.equal(
    updateNoteRawMarkdown(plainNote, { content: "Updated plain lines" }),
    "Updated plain lines\n",
  );
  assert.equal(
    updateNoteRawMarkdown(plainNote, {
      title: "Explicit New Title",
      content: "Updated plain lines",
    }),
    "# Explicit New Title\n\nUpdated plain lines\n",
  );

  // restoreCardMarkdownMentions handles direct wikilink without alias when label matches stem
  const catalog: MentionCatalog = { [plainNote.key]: plainNote };
  assert.equal(
    restoreCardMarkdownMentions(
      "Link to [plain](#note%3Anotes%2Fplain.md)",
      catalog,
    ),
    "Link to [[notes/plain]]",
  );
});

test("ZIP writer produces valid UTF-8 filenames, CRC-32 checksums, and rejects path traversal", () => {
  assert.equal(
    computeCrc32(new TextEncoder().encode("123456789")),
    0xcbf43926,
  );
  assert.equal(normalizeZipEntryPath("./notes//spatial.md"), "notes/spatial.md");
  assert.throws(() => normalizeZipEntryPath("../escape.md"));
  assert.throws(() => normalizeZipEntryPath("notes/../../escape.md"));

  const archive = createZipArchive(
    [
      { path: "空间画布/空间画布.canvas", content: '{"nodes":[],"edges":[]}\n' },
      { path: "空间画布/notes/空间锚点.md", content: "# 空间锚点\n\n正文内容。\n" },
    ],
    { mtime: new Date("2026-12-26T08:00:00Z") },
  );

  const inspected = inspectZipWithPython(archive);
  assert.equal(inspected.badFile, null);
  assert.equal(
    inspected.entries["空间画布/notes/空间锚点.md"]?.text,
    "# 空间锚点\n\n正文内容。\n",
  );
  assert.equal(
    (inspected.entries["空间画布/notes/空间锚点.md"]!.flagBits & 0x0800) !== 0,
    true,
  );
});
