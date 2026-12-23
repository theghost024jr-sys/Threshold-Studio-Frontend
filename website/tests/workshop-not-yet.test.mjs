import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { RELATIONSHIPS, relationshipForTurn } from "../scripts/workshop-not-yet.js";

const root = new URL("../", import.meta.url);

test("the screw changes relationship, not message content", () => {
  assert.deepEqual(
    [-1, 0, 1].map((turn) => RELATIONSHIPS[turn].name),
    ["Fragment", "Invitation", "Promise"]
  );
  assert.equal(relationshipForTurn(-1).key, "fragment");
  assert.equal(relationshipForTurn(0).key, "invitation");
  assert.equal(relationshipForTurn(1).key, "promise");
  assert.equal(relationshipForTurn("unexpected").key, "invitation");
});

test("the Workshop page declares presentation-only mechanics and a stable message", async () => {
  const page = await readFile(new URL("workshop-not-yet.html", root), "utf8");
  const style = await readFile(new URL("styles/workshop-not-yet.css", root), "utf8");

  assert.match(page, /We left room for what has not met us yet\./);
  assert.match(page, /does not assert Engine state, persistence, physics, or history/);
  assert.match(page, /id="relationship-turn"[^>]+type="range"/s);
  assert.match(style, /\.workshop\[data-relation="fragment"\]/);
  assert.match(style, /\.workshop\[data-relation="promise"\]/);
  assert.doesNotMatch(page, /localStorage|sessionStorage|fetch\(/);
});
