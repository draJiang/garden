import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getAllPostSlugs } from "../src/lib/content.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POSTS_UUID_REF_RE =
  /posts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const RESERVED_SLUGS = new Set([
  "posts",
  "about",
  "api",
  "notes",
  "whiteboards",
  "highlights",
  "books",
  "ai",
  "sitemap",
  "robots",
  "_next",
  "404",
]);

function walkContentFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkContentFiles(full));
    } else if (entry.name.endsWith(".md") || entry.name.endsWith(".canvas")) {
      results.push(full);
    }
  }
  return results;
}

test("all post filenames are clean, non-UUID, non-reserved SEO slugs", () => {
  const slugs = getAllPostSlugs();
  assert.ok(slugs.length >= 65);

  const seen = new Set<string>();
  for (const slug of slugs) {
    assert.ok(!UUID_RE.test(slug), `Post filename still uses UUID: ${slug}`);
    assert.ok(SLUG_RE.test(slug), `Post filename is not a clean slug: ${slug}`);
    assert.ok(!RESERVED_SLUGS.has(slug), `Post filename uses reserved segment: ${slug}`);
    assert.ok(!seen.has(slug), `Duplicate slug: ${slug}`);
    seen.add(slug);
  }
});

test("no dangling posts/<uuid> wikilink references remain in content/", () => {
  const contentDir = path.join(process.cwd(), "content");
  for (const file of walkContentFiles(contentDir)) {
    const raw = fs.readFileSync(file, "utf8");
    assert.equal(
      POSTS_UUID_REF_RE.test(raw),
      false,
      `Found dangling posts/<uuid> reference in ${path.relative(process.cwd(), file)}`,
    );
  }
});
