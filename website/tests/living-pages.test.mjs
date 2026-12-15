import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const expectedIds = [
  "role-expressions",
  "species-signals",
  "index-0001",
  "index-0002",
  "index-0003",
  "index-0004",
  "glyph_fog",
  "glyph_expand",
  "glyph_collapse",
  "glyph_soil"
];

const parallaxScenes = new Map([
  ["role-expressions", "roles"],
  ["species-signals", "signals"],
  ["index-0001", "threshold"],
  ["index-0002", "notes"],
  ["index-0003", "posts"],
  ["index-0004", "projects"],
  ["glyph_expand", "expand"],
  ["glyph_collapse", "collapse"],
  ["glyph_soil", "soil"]
]);

test("keeps the Herb Room east threshold as an authored environmental reveal", async () => {
  const [configuration, herbRoom] = await Promise.all([
    readFile(new URL("../config/living-pages.json", import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL("../environment/herbroom.html", import.meta.url), "utf8")
  ]);
  assert.ok(!configuration.pages.some((page) => page.noteId === "herbroom-threshold-east"));
  assert.match(herbRoom, /east-threshold__cue" href="\/environment\/basin\.html"/);
  assert.match(herbRoom, /const revealEast = \(clientX\)/);
  assert.match(herbRoom, /class="garden-window"/);
  assert.match(herbRoom, /function scheduleGardenWind/);
  assert.match(herbRoom, /function playGardenAir/);
  assert.match(herbRoom, /function selectGardenProjection/);
  assert.match(herbRoom, /note\.publish \|\| note\.draft/);
  assert.match(herbRoom, /_publish\\\/housegarden/);
  assert.match(herbRoom, /has-garden-flora/);
  assert.match(herbRoom, /has-garden-pollinator/);
  assert.doesNotMatch(herbRoom, /butterfly\.png/i);
  assert.match(herbRoom, /is-garden-observing/);
  assert.match(herbRoom, /The sill holds the Garden at a distance\./);
  assert.doesNotMatch(herbRoom, /garden-window[^>]*href=/);
  assert.match(herbRoom, /function windEvent/);
  assert.match(herbRoom, /function renderPublishedBook/);
  assert.match(herbRoom, /function enableRoomSound/);
  assert.match(herbRoom, /function playRoomCue/);
  assert.match(herbRoom, /function playWindChimes/);
  assert.match(herbRoom, /function updateHeldBottle/);
  assert.match(herbRoom, /function waterPlant/);
  assert.match(herbRoom, /is-bottle-dragging/);
  assert.match(herbRoom, /is-pouring/);
  assert.match(herbRoom, /class="book-sit-cue"/);
  assert.match(herbRoom, /class="book-read-cue"/);
  assert.match(herbRoom, /is-book-attended/);
  assert.match(herbRoom, /publishedBooks\.get\(watered \? 'index-0002' : 'index-0001'\)/);
  assert.doesNotMatch(herbRoom, /class="wind-chimes"/);
  assert.match(herbRoom, /is-wind-light/);
  assert.match(herbRoom, /is-wind-moderate/);
  assert.match(herbRoom, /is-wind-strong/);
  assert.match(herbRoom, /roomAudio\.close\(\)/);
  assert.match(herbRoom, /publishedBooks\.set\(note\.id, note\)/);
  assert.match(herbRoom, /is-watered/);
  assert.match(herbRoom, /is-book-ready/);
});

test("binds every living scaffold route to one publishable vault note", async () => {
  const [configuration, vault] = await Promise.all([
    readFile(new URL("../config/living-pages.json", import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL("../data/threshold-vault.json", import.meta.url), "utf8").then(JSON.parse)
  ]);
  assert.deepEqual(configuration.pages.map((page) => page.noteId), expectedIds);

  for (const page of configuration.pages) {
    const note = vault.documents.find((document) => document.id === page.noteId);
    assert.ok(note, `${page.noteId} must resolve to a vault record`);
    assert.equal(note.publish, true);
    assert.notEqual(note.draft, true);
    assert.ok(Array.isArray(page.branches) && page.branches.length > 0);

    const file = new URL(`..${page.route}`, import.meta.url);
    await access(file);
    const source = await readFile(file, "utf8");
    assert.match(source, new RegExp(`data-vault-note-id="${page.noteId}"`));
    for (const branch of page.branches) {
      assert.match(branch.route, /^\/(?:[^/]+\/)*[^/]+\.html$/);
    }
  }
});

test("adds optional parallax to text-led World Map living pages", async () => {
  const [configuration, vault, map, script, styles] = await Promise.all([
    readFile(new URL("../config/living-pages.json", import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL("../data/threshold-vault.json", import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL("../world-map.html", import.meta.url), "utf8"),
    readFile(new URL("../scripts/living-page.js", import.meta.url), "utf8"),
    readFile(new URL("../styles/living-page.css", import.meta.url), "utf8")
  ]);
  const mapRoutes = new Set(
    [...map.matchAll(/class="world-map-node[^"]*" href="([^"]+)"/g)].map(([, href]) => {
      const normalized = href.startsWith("/") ? href : `/${href}`;
      return normalized.split(/[?#]/)[0];
    })
  );

  for (const [noteId, scene] of parallaxScenes) {
    const page = configuration.pages.find((candidate) => candidate.noteId === noteId);
    const note = vault.documents.find((document) => document.id === noteId);
    assert.ok(page, `${noteId} must remain a declared living page`);
    assert.ok(note.body.trim().length > 0, `${noteId} must retain published text`);

    const source = await readFile(new URL(`..${page.route}`, import.meta.url), "utf8");
    assert.match(source, new RegExp(`data-parallax-scene="${scene}"`));
    assert.ok(mapRoutes.has(page.route), `${page.route} must remain on the World Map`);
  }

  assert.match(script, /function initializeLivingPageParallax/);
  assert.match(script, /prefers-reduced-motion: reduce/);
  assert.match(styles, /body\[data-parallax-scene="threshold"\]/);
  assert.match(styles, /body\[data-parallax-scene="notes"\]/);
  assert.match(styles, /body\[data-parallax-scene="posts"\]/);
  assert.match(styles, /body\[data-parallax-scene="projects"\]/);
  assert.match(styles, /body\[data-parallax-scene="expand"\]/);
  assert.match(styles, /body\[data-parallax-scene="collapse"\]/);
  assert.match(styles, /body\[data-parallax-scene="soil"\]/);
  assert.match(styles, /body\[data-parallax-scene="roles"\]/);
  assert.match(styles, /body\[data-parallax-scene="signals"\]/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
});

test("renders authored vault links only through declared living routes", async () => {
  const [source, contract] = await Promise.all([
    readFile(new URL("../scripts/living-page.js", import.meta.url), "utf8"),
    readFile(new URL("../scripts/living-page-contract.js", import.meta.url), "utf8")
  ]);
  assert.match(source, /validateLivingPagePublication/);
  assert.match(contract, /No declared living route resolves/);
  assert.match(contract, /has no declared branch destination/);
  assert.match(source, /Published media .* is not available/);
  assert.match(source, /document\.createElement\("a"\)/);
  assert.match(source, /threshold\.livingPage\.publication\./);
  assert.match(source, /Last published copy; live update unavailable\./);
  assert.match(source, /The published record is unavailable\. Return to the Hub and try again later\./);
  assert.match(source, /validateLivingPagePublication\(\{\s*noteId,\s*page: cached\.page/s);
  assert.doesNotMatch(source, /error instanceof Error \? error\.message/);
  assert.doesNotMatch(source, /\.innerHTML\s*=/);
});
