import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Rava turns pressure into three legible terrain readings", async () => {
  const page = await read("../portal/src/pages/Rava.jsx");

  assert.match(page, /name: 'Hold'/);
  assert.match(page, /name: 'Reshape'/);
  assert.match(page, /name: 'Listen'/);
  assert.match(page, /Pressure becomes terrain/);
  assert.match(page, /aria-live="polite"/);
  assert.match(page, /aria-pressed=\{index === state\}/);
  assert.match(page, /recordReturnState\('Rava', states\[index\]\.name, states\[index\]\.detail\)/);
});

test("Rava retains his established identity and passages", async () => {
  const page = await read("../portal/src/pages/Rava.jsx");

  assert.match(page, /The Sixth Guest · Gravemarrow/);
  assert.match(page, /earthquake wearing a body/);
  assert.match(page, /Weight is not permanence/);
  assert.match(page, /to="\/drift-systems"/);
  assert.match(page, /to="\/glyphs\/hourglass"/);
  assert.match(page, /to="\/"/);
});

test("Rava's field supports responsive and reduced-motion presentation", async () => {
  const stylesheet = await read("../portal/src/pages/Rava.css");

  assert.match(stylesheet, /\.rava-state-1 \.rava-field__water/);
  assert.match(stylesheet, /\.rava-state-2 \.rava-field__fault/);
  assert.match(stylesheet, /@media \(max-width: 860px\)/);
  assert.match(stylesheet, /@media \(prefers-reduced-motion: reduce\)/);
});
