import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  applyBoardEditToCanvas,
  canvasToBoardScene,
  createMentionCardId,
  findCardIdForMention,
  mentionTargetToCard,
} from "../src/lib/canvas-adapter.ts";
import {
  collectMentionCatalogForPost,
  getPostBySlug,
  loadAllMentionTargets,
} from "../src/lib/content.ts";
import {
  computeMentionInsertFrame,
  createRemarkMentionsPlugin,
  extractMentionRefsFromMarkdown,
  parseHighlightMarkdown,
  parseNoteMarkdown,
  parseReadspaceReferenceHref,
  resolveMentionTarget,
  rewriteCardMarkdownMentions,
} from "../src/lib/mentions.ts";
import type { JsonCanvasDocument, MentionCatalog } from "../src/lib/types.ts";

test("parses Note and Highlight markdown in both flat and Quipu book formats", () => {
  const noteWithFrontmatter = parseNoteMarkdown(
    "Body line\n\nSecond paragraph",
    { title: "Design Note", id: "note-1", color: "blue" },
    "notes/design-note.md",
  );
  assert.equal(noteWithFrontmatter.key, "note:notes/design-note.md");
  assert.equal(noteWithFrontmatter.kind, "note");
  assert.equal(noteWithFrontmatter.id, "note-1");
  assert.equal(noteWithFrontmatter.title, "Design Note");
  assert.equal(noteWithFrontmatter.content, "Body line\n\nSecond paragraph");

  const noteWithH1 = parseNoteMarkdown(
    "# Derived Heading\n\nContent after heading",
    {},
    "notes/derived.md",
  );
  assert.equal(noteWithH1.title, "Derived Heading");
  assert.equal(noteWithH1.content, "Content after heading");

  const bookHighlight = parseHighlightMarkdown(
    "> First quoted line\n> Second quoted line\n\nAnnotation with [[notes/design-note]]",
    {
      book: "[[books/Dune/Dune|Dune]]",
      uri: "quipu://highlight/hl-dune-1?library=lib-9",
      color: "yellow",
    },
    "books/Dune/highlights/Water of Life.md",
  );
  assert.equal(bookHighlight.kind, "highlight");
  assert.equal(bookHighlight.id, "hl-dune-1");
  assert.equal(bookHighlight.source, "Dune");
  assert.equal(bookHighlight.title, "Dune");
  assert.equal(bookHighlight.quote, "First quoted line\nSecond quoted line");
  assert.equal(bookHighlight.content, "Annotation with [[notes/design-note]]");
  assert.equal(bookHighlight.label, "First quoted line");
});

test("resolves wikilinks, escaped table pipes, readspace-reference URIs, and ignores code & embeds", () => {
  const note = parseNoteMarkdown("Body", { title: "Spatial Anchoring", id: "n-1" }, "notes/spatial-anchoring.md");
  const hl = parseHighlightMarkdown(
    "> Pattern quote\n\nNote",
    { book: "Timeless Way", uri: "quipu://highlight/hl-42" },
    "books/Timeless Way/highlights/pattern-language.md",
  );
  const catalog: MentionCatalog = {
    [note.key]: note,
    [hl.key]: hl,
  };

  const md = [
    "See [[notes/spatial-anchoring|Spatial Anchoring]] and [[pattern-language\\|Pattern]].",
    "Legacy [@Pattern](readspace-reference:highlight/hl-42?label=Pattern).",
    "Embed ![[assets/diagram.png]] and inline `[[ignored]]`.",
    "```md",
    "[[also-ignored]]",
    "```",
  ].join("\n");

  const refs = extractMentionRefsFromMarkdown(md);
  assert.equal(refs.length, 3);
  assert.equal(resolveMentionTarget(refs[0]!.raw, catalog, refs[0]!.preferredKind)?.key, note.key);
  assert.equal(resolveMentionTarget(refs[1]!.raw, catalog, refs[1]!.preferredKind)?.key, hl.key);
  assert.equal(resolveMentionTarget(refs[2]!.raw, catalog, refs[2]!.preferredKind)?.key, hl.key);

  assert.deepEqual(
    parseReadspaceReferenceHref("readspace-reference:highlight/hl-42?label=Pattern%20Quote"),
    { kind: "highlight", id: "hl-42", fallbackLabel: "Pattern Quote" },
  );

  // Remark plugin transforms wikilinks and readspace-reference links while skipping code/embeds
  interface TestAstNode {
    type: string;
    value?: string;
    url?: string;
    children?: TestAstNode[];
    data?: { hName?: string; hProperties?: Record<string, string | undefined> };
  }
  const tree: TestAstNode = {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          { type: "text", value: "Before [[Spatial Anchoring]] and ![[img.png]] and [[Missing Note]]" },
          {
            type: "link",
            url: "readspace-reference:highlight/hl-42?label=Quote",
            children: [{ type: "text", value: "@Quote" }],
          },
        ],
      },
      {
        type: "code",
        value: "[[Spatial Anchoring]]",
      },
    ],
  };

  createRemarkMentionsPlugin(catalog)()(tree);
  const paraChildren = tree.children![0]!.children!;
  const mentionNodes = paraChildren.filter((n) => n.type === "quipuMention");
  assert.equal(mentionNodes.length, 3);
  assert.equal(mentionNodes[0]!.data?.hProperties?.["data-mention-key"], note.key);
  assert.equal(mentionNodes[0]!.data?.hProperties?.["data-mention-kind"], "note");
  assert.equal(mentionNodes[1]!.data?.hProperties?.["data-mention-missing"], "true");
  assert.equal(mentionNodes[2]!.data?.hProperties?.["data-mention-key"], hl.key);
  assert.equal(mentionNodes[2]!.data?.hProperties?.["data-mention-kind"], "highlight");
  assert.equal(tree.children![1]!.value, "[[Spatial Anchoring]]");

  // Rewriting card markdown mentions converts wikilinks to clickable #key references
  const rewritten = rewriteCardMarkdownMentions(
    "Related: [[notes/spatial-anchoring|Anchor]] and `[[notes/spatial-anchoring]]`",
    catalog,
  );
  assert.equal(
    rewritten,
    `Related: [Anchor](#${encodeURIComponent(note.key)}) and \`[[notes/spatial-anchoring]]\``,
  );
});

test("hydrates file-backed Note/Highlight nodes, matches existing cards, and writes file nodes losslessly on insert", () => {
  const fullCatalog = loadAllMentionTargets();
  const post = getPostBySlug("spatial-reading-notes");
  assert.ok(post);
  assert.ok(post.whiteboard);

  const noteTarget = resolveMentionTarget("notes/spatial-anchoring", post.mentions, "note");
  const existingHlTarget = resolveMentionTarget("slip-box-dialogue", post.mentions, "highlight");
  const hlTarget = resolveMentionTarget("pattern-language", post.mentions, "highlight");
  assert.ok(noteTarget);
  assert.ok(existingHlTarget);
  assert.ok(hlTarget);

  // Hydrate reading-flow.canvas with mention catalog
  const scene = canvasToBoardScene(post.whiteboard.canvas, post.mentions);
  const existingNoteCard = scene.cards.find((c) => c.id === "rf-note-anchoring");
  assert.ok(existingNoteCard);
  assert.equal(existingNoteCard.kind, "note");
  assert.equal(existingNoteCard.title, "Spatial Anchoring");
  assert.equal(existingNoteCard.color, "blue");

  const existingHlCard = scene.cards.find((c) => c.id === "rf-hl-slipbox");
  assert.ok(existingHlCard);
  assert.equal(existingHlCard.kind, "highlight");
  assert.equal(existingHlCard.title, "How to Take Smart Notes");
  assert.match(existingHlCard.quote ?? "", /slip-box is designed/);

  // Existing Note & Highlight targets match their board cards; missing target returns null
  assert.equal(findCardIdForMention(scene, noteTarget), "rf-note-anchoring");
  assert.equal(findCardIdForMention(scene, existingHlTarget), "rf-hl-slipbox");
  assert.equal(findCardIdForMention(scene, hlTarget), null);

  // Non-target glob file card in garden-architecture.canvas remains a custom file stub
  const archCanvas = JSON.parse(
    fs.readFileSync(
      path.resolve(process.cwd(), "content/whiteboards/garden-architecture.canvas"),
      "utf8",
    ),
  ) as JsonCanvasDocument;
  const archScene = canvasToBoardScene(archCanvas, fullCatalog);
  const globCard = archScene.cards.find((c) => c.id === "node-content");
  assert.equal(globCard?.kind, "custom");

  // Insert Highlight target into the current viewport and patch JSON Canvas losslessly
  const viewport = {
    x: 200,
    y: 100,
    width: 800,
    height: 600,
    center: { x: 600, y: 400 },
  };
  const frame1 = computeMentionInsertFrame(hlTarget, viewport, scene.cards);
  assert.equal(frame1.x, Math.round(600 - frame1.width / 2));
  assert.equal(frame1.y, Math.round(400 - frame1.height / 2));

  // Second insertion at the exact same viewport cascades to avoid pixel-perfect overlap
  const frame2 = computeMentionInsertFrame(hlTarget, viewport, [...scene.cards, frame1]);
  assert.equal(frame2.x, frame1.x + 28);
  assert.equal(frame2.y, frame1.y + 28);

  const existingIds = new Set(post.whiteboard.canvas.nodes.map((n) => n.id));
  const cardId = createMentionCardId(hlTarget, existingIds);
  const insertedCard = mentionTargetToCard(
    hlTarget,
    { id: cardId, ...frame1 },
    post.mentions,
  );
  assert.equal(insertedCard.kind, "highlight");
  assert.equal(insertedCard.title, "The Timeless Way of Building");
  assert.match(insertedCard.quote ?? "", /Each pattern describes/);
  assert.match(insertedCard.content ?? "", /#note%3Anotes%2Fspatial-anchoring\.md/);

  const patchedCanvas = applyBoardEditToCanvas(post.whiteboard.canvas, {
    type: "create-card",
    card: insertedCard,
  });
  const newNode = patchedCanvas.nodes.find((n) => n.id === cardId);
  assert.ok(newNode);
  assert.equal(newNode.type, "file");
  assert.equal(newNode.file, hlTarget.relPath);
  assert.equal(newNode.color, "3"); // amber preset

  // Re-projecting the patched canvas finds the newly inserted card
  const nextScene = canvasToBoardScene(patchedCanvas, post.mentions);
  assert.equal(findCardIdForMention(nextScene, hlTarget), cardId);
});

test("collectMentionCatalogForPost gathers transitive mentions for posts without a whiteboard", () => {
  const fullCatalog = loadAllMentionTargets();
  const post = getPostBySlug("why-local-first-markdown");
  assert.ok(post);
  assert.equal(post.whiteboard, null);

  const calm = resolveMentionTarget("highlights/calm-technology", post.mentions, "highlight");
  assert.ok(calm);
  assert.equal(calm.source, "Designing Calm Technology");

  // Transitive check: mentioning pattern-language pulls in notes/spatial-anchoring referenced inside its annotation
  const scoped = collectMentionCatalogForPost(
    "Ref [[books/The Timeless Way of Building/highlights/pattern-language]]",
    null,
    fullCatalog,
  );
  assert.ok(resolveMentionTarget("pattern-language", scoped, "highlight"));
  assert.ok(resolveMentionTarget("notes/spatial-anchoring", scoped, "note"));
});
