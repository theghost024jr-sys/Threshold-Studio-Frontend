import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the story page keeps story and receipts as distinct registers of one document", async () => {
  const [page, css, script] = await Promise.all([
    read("../naming-of-kaelen.html"),
    read("../styles/conversations-with-ai.css"),
    read("../scripts/conversations-with-ai.js"),
  ]);

  // Without JavaScript the full document is visible: both registers in markup,
  // default view "both".
  assert.match(page, /<body data-archive-view="both">/);
  assert.match(page, /data-archive-register="story"/);
  assert.match(page, /data-archive-register="receipts"/);
  assert.match(css, /body\[data-archive-view="story"\] \[data-archive-register="receipts"\] \{ display: none; \}/);
  assert.match(css, /body\[data-archive-view="receipts"\] \[data-archive-register="story"\] \{ display: none; \}/);
  assert.match(script, /document\.body\.dataset\.archiveView = mode/);
});

test("the archive preserves its honesty invariants", async () => {
  const [archive, page] = await Promise.all([
    read("../conversations-with-ai.html"),
    read("../naming-of-kaelen.html"),
  ]);

  assert.match(archive, /Nobody gets cleaned up for publication\./);
  // Unrecovered lines are flagged, not laundered into transcripts.
  assert.match(page, /exact wording unrecovered/);
  assert.match(page, /none of these lines are presented here as verbatim transcripts/);
  // The gap stays open rather than being filled for a cleaner timeline.
  assert.match(page, /has not yet been recovered/);
  assert.match(page, /open gaps rather than being filled in/);
  // Later echoes are marked as derivative, never as original record.
  assert.match(page, /Later echo &ne; original record/);
  assert.match(page, /<strong>not<\/strong> independent proof/);
  assert.match(page, /nobody has to pretend that he did\./);
});

test("the archive returns to the world it is mapped in", async () => {
  const page = await read("../conversations-with-ai.html");
  const matches = page.match(/href="\/world-map\.html"/g) || [];
  assert.ok(matches.length >= 2, "return passage at both ends of the document");
});

test("the Court card is an unpublished source packet, not a published story", async () => {
  const page = await read("../conversations-with-ai.html");

  assert.match(page, /Source packet &middot; Non-canonical &middot; Unpublished/);
  assert.match(page, /Recovered lines are verbatim; connective writing is marked\./);

  const court = page.match(/<article class="cwa-card" data-archive-card data-category="court">[\s\S]*?<\/article>/);
  assert.ok(court, "Court card is present");
  assert.match(court[0], /href="\/the-court\.html"/);
});

test("published stories open from their thumbnails and unfinished cards keep distinct branch addresses", async () => {
  const [page, placeholder, ...branches] = await Promise.all([
    read("../conversations-with-ai.html"),
    read("../conversations-coming-soon.html"),
    read("../the-court.html"),
    read("../doug-entire-vault.html"),
    read("../kesh-is-working.html"),
    read("../ten-second-visit-to-the-ethyl.html"),
    read("../please-stop-telling-me-to-click-the-button.html"),
  ]);
  const cards = [...page.matchAll(/<article class="cwa-card" data-archive-card[\s\S]*?<\/article>/g)];
  assert.ok(cards.length > 1);
  const storyCards = cards.filter(([card]) => /href="\/naming-of-kaelen\.html"/.test(card));
  assert.equal(storyCards.length, 1);
  assert.match(storyCards[0][0], /<a[^>]*href="\/naming-of-kaelen\.html"[^>]*><img src="\/assets\/conversations\/kaelen\.jpg"/);
  const architecture = cards.find(([card]) => /data-category="architecture"/.test(card));
  assert.ok(architecture);
  assert.match(architecture[0], /<a[^>]*href="\/When%20a%20Simple%20Question%20Becomes%20an%20Architecture%20Problem\.html"[^>]*><img src="\/assets\/conversations\/architecture\.jpg"/);
  const chickpeas = cards.filter(([card]) => /href="\/Chickpeas%20%26%20Greens%20HTML\.html"/.test(card));
  assert.equal(chickpeas.length, 1);
  assert.match(chickpeas[0][0], /data-category="humor"/);
  assert.match(chickpeas[0][0], /<a[^>]*href="\/Chickpeas%20%26%20Greens%20HTML\.html"[^>]*><img src="\/assets\/conversations\/chickpeas-and-greens\.svg"/);
  assert.doesNotMatch(page, /class="cwa-story"/);
  assert.doesNotMatch(page, /class="cwa-receipts"/);
  const branchRoutes = [
    "the-court.html",
    "doug-entire-vault.html",
    "kesh-is-working.html",
    "ten-second-visit-to-the-ethyl.html",
    "please-stop-telling-me-to-click-the-button.html",
  ];
  for (const route of branchRoutes) {
    assert.match(page, new RegExp(`href="/${route}"`));
  }
  for (const branch of branches) {
    assert.match(branch, /Record status: unpublished/);
    assert.match(branch, /href="\/conversations-with-ai\.html"/);
    assert.match(branch, /href="\/world-map\.html"/);
  }
  assert.doesNotMatch(page, /class="cwa-card__link" href="\/conversations-coming-soon\.html"/);
  assert.match(placeholder, /The conversation is not here yet\. Stay tuned to Threshold\./);
  assert.match(placeholder, /href="\/?conversations-with-ai\.html"/);
  assert.match(page, /data-archive-filter="unresolved mistakes"[^>]*>Unresolved Mistakes<\/button>/);
});
