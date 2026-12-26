import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

let server;
let base;

test.beforeAll(async () => {
  const allowed = new Set([
    "/living-foundation.html",
    "/styles/living-foundation.css",
    "/scripts/living-foundation.js"
  ]);
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (!allowed.has(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const contents = await readFile(new URL(`..${path}`, import.meta.url));
      const type = path.endsWith(".css") ? "text/css" : path.endsWith(".js") ? "text/javascript" : "text/html";
      response.writeHead(200, { "Content-Type": `${type}; charset=utf-8` }).end(contents);
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`the 3D cave responds to movement and growth at ${viewport.width}px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    await page.goto(`${base}/living-foundation.html`);
    const scene = page.getByRole("group", { name: "Living foundation cave" });
    await expect(page.locator("[data-render-status]")).toBeEmpty();
    await expect(scene).toHaveAttribute("data-state", "ready");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const before = await scene.screenshot();
    await scene.focus();
    await page.keyboard.press("ArrowRight");
    await expect(scene).toHaveAttribute("data-camera", "0.09,0.00,0.20");
    const turned = await scene.screenshot();
    expect(turned.equals(before)).toBe(false);
    await page.getByRole("button", { name: "Move forward" }).click();
    await expect(scene).not.toHaveAttribute("data-camera", "0.09,0.00,0.20");
    const bounds = await scene.boundingBox();
    const beforeGrowth = await page.locator("[data-material]").screenshot();
    await scene.click({ position: { x: bounds.width * 0.6, y: bounds.height * 0.55 } });
    await expect(scene).toHaveAttribute("data-interactions", "1");
    await expect(scene).toHaveAttribute("data-state", "settled");
    expect(Number(await scene.getAttribute("data-segments"))).toBeGreaterThan(9);
    const afterGrowth = await page.locator("[data-material]").screenshot();
    expect(afterGrowth.equals(beforeGrowth)).toBe(false);
  });
}

test("dragging changes the camera without triggering growth", async ({ page }) => {
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  const box = await scene.boundingBox();
  await page.mouse.move(box.width * 0.5, box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.width * 0.65, box.height * 0.55, { steps: 4 });
  await page.mouse.up();
  await expect(scene).not.toHaveAttribute("data-camera", "0.00,0.00,0.20");
  await expect(scene).toHaveAttribute("data-interactions", "0");
  await page.getByRole("button", { name: "RESET" }).click();
  await expect(scene).toHaveAttribute("data-camera", "0.00,0.00,0.20");
});

test("reset interrupts growth and restores the camera and local state", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  await scene.evaluate((element) => {
    element.addEventListener("pointerup", () => {
      window.stateBeforeReset = element.dataset.state;
      document.querySelector("[data-reset]").click();
    }, { once: true });
  });
  await scene.click();
  expect(await page.evaluate(() => window.stateBeforeReset)).toBe("growing");
  await expect(scene).toHaveAttribute("data-state", "ready");
  await expect(scene).toHaveAttribute("data-interactions", "0");
  await expect(scene).toHaveAttribute("data-segments", "0");
  await expect(scene).toHaveAttribute("data-camera", "0.00,0.00,0.20");
  await page.waitForTimeout(1600);
  await expect(scene).toHaveAttribute("data-state", "ready");
  await scene.click();
  await expect(scene).toHaveAttribute("data-interactions", "1");
});

test("keyboard and reduced motion work without persistence or Engine requests", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    window.storageWrites = 0;
    Storage.prototype.setItem = function (...args) {
      window.storageWrites += 1;
      return write.apply(this, args);
    };
  });
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.getByRole("group", { name: "Living foundation cave" });
  await scene.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("w");
  await page.keyboard.press("Enter");
  await expect(scene).toHaveAttribute("data-state", "settled");
  await expect(scene).toHaveAttribute("data-interactions", "1");
  await expect(page.locator("[data-announcement]")).toContainText("1 touch");
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-interactions", "2");
  expect(await page.evaluate(() => window.storageWrites)).toBe(0);
  expect(requests).toEqual([
    "/living-foundation.html",
    "/styles/living-foundation.css",
    "/scripts/living-foundation.js"
  ]);
});

test("pollen follows the pointer without triggering growth", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const names = new WeakMap();
    const getLocation = WebGLRenderingContext.prototype.getUniformLocation;
    const uniform2fv = WebGLRenderingContext.prototype.uniform2fv;
    const uniform1f = WebGLRenderingContext.prototype.uniform1f;
    window.pollenUniforms = {};
    WebGLRenderingContext.prototype.getUniformLocation = function (program, name) {
      const location = getLocation.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    WebGLRenderingContext.prototype.uniform2fv = function (location, value) {
      if (names.get(location) === "u_focus") window.pollenUniforms.focus = Array.from(value);
      return uniform2fv.call(this, location, value);
    };
    WebGLRenderingContext.prototype.uniform1f = function (location, value) {
      if (names.get(location) === "u_response") window.pollenUniforms.response = value;
      if (names.get(location) === "u_reaction") window.pollenUniforms.reaction = value;
      return uniform1f.call(this, location, value);
    };
  });
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto(`${base}/living-foundation.html`);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.focus)).toBeDefined();
  await page.mouse.move(750, 320);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.focus?.map((value) => Math.round(value * 100) / 100))).toEqual([0.5, 0.2]);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.response)).toBeGreaterThan(0.6);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.reaction)).toBe(1);
  await expect(page.locator("[data-foundation]")).toHaveAttribute("data-interactions", "0");
  await page.mouse.down();
  await page.mouse.move(700, 360);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.reaction)).toBe(2);
  await page.mouse.up();
});

test("reduced motion keeps pollen still until a deliberate interaction", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const names = new WeakMap();
    const getLocation = WebGLRenderingContext.prototype.getUniformLocation;
    const uniform1f = WebGLRenderingContext.prototype.uniform1f;
    window.pollenUniforms = {};
    WebGLRenderingContext.prototype.getUniformLocation = function (program, name) {
      const location = getLocation.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    WebGLRenderingContext.prototype.uniform1f = function (location, value) {
      const name = names.get(location);
      if (["u_motion", "u_response", "u_pattern", "u_reaction"].includes(name)) window.pollenUniforms[name] = value;
      return uniform1f.call(this, location, value);
    };
  });
  await page.goto(`${base}/living-foundation.html`);
  await expect.poll(() => page.evaluate(() => window.pollenUniforms.u_response)).toBe(0);
  await page.mouse.move(600, 300);
  expect(await page.evaluate(() => window.pollenUniforms.u_response)).toBe(0);
  const scene = page.locator("[data-foundation]");
  await scene.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.pollenUniforms)).toMatchObject({
    u_motion: 0, u_response: 1, u_pattern: 1, u_reaction: 3
  });
  await page.keyboard.press("Space");
  await expect.poll(() => page.evaluate(() => window.pollenUniforms)).toMatchObject({
    u_pattern: 0, u_reaction: 4
  });
});

test("pollen briefly remembers movement speed and clears that wake for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const names = new WeakMap();
    const getLocation = WebGLRenderingContext.prototype.getUniformLocation;
    const uniform4fv = WebGLRenderingContext.prototype.uniform4fv;
    window.pollenWakes = [];
    WebGLRenderingContext.prototype.getUniformLocation = function (program, name) {
      const location = getLocation.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    WebGLRenderingContext.prototype.uniform4fv = function (location, value) {
      if (names.get(location) === "u_wakes[0]") window.pollenWakes = Array.from(value);
      return uniform4fv.call(this, location, value);
    };
  });
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  await scene.dispatchEvent("pointermove", { pointerType: "mouse", clientX: 400, clientY: 300 });
  await page.waitForTimeout(350);
  await scene.dispatchEvent("pointermove", { pointerType: "mouse", clientX: 410, clientY: 300 });
  await expect.poll(() => page.evaluate(() => window.pollenWakes[2])).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.pollenWakes[3])).toBeLessThan(0.3);
  await page.waitForTimeout(120);
  await scene.dispatchEvent("pointerleave", { pointerType: "mouse" });
  await page.evaluate(() => {
    const target = document.querySelector("[data-foundation]");
    target.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 500, clientY: 300 }));
    target.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 900, clientY: 300 }));
  });
  await expect.poll(() => page.evaluate(() => window.pollenWakes[7])).toBeGreaterThan(0.9);
  await expect.poll(() => page.evaluate(() => window.pollenWakes.every((value) => value === 0)), {
    timeout: 10000
  }).toBe(true);
  await scene.dispatchEvent("pointerleave", { pointerType: "mouse" });
  await page.evaluate(() => {
    const target = document.querySelector("[data-foundation]");
    target.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 500, clientY: 300 }));
    target.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 800, clientY: 300 }));
  });
  await expect.poll(() => page.evaluate(() => window.pollenWakes[2])).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(() => window.pollenWakes.every((value) => value === 0))).toBe(true);
});

test("pollen sound is opt-in and can be muted", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    window.pollenNotes = 0;
    window.audioContexts = 0;
    const parameter = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
    window.AudioContext = class {
      constructor() {
        window.audioContexts++;
        this.state = "suspended";
        this.currentTime = 0;
        this.destination = {};
      }
      resume() { this.state = "running"; return Promise.resolve(); }
      createGain() { return { gain: parameter(), connect() {} }; }
      createOscillator() {
        return { frequency: parameter(), connect() {}, start() { window.pollenNotes++; }, stop() {} };
      }
    };
  });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  const sound = page.getByRole("button", { name: "Pollen sound" });
  await scene.click();
  expect(await page.evaluate(() => window.audioContexts)).toBe(0);
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await scene.click();
  expect(await page.evaluate(() => window.pollenNotes)).toBe(0);
  await scene.click();
  expect(await page.evaluate(() => window.pollenNotes)).toBe(1);
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await scene.click();
  await scene.click();
  expect(await page.evaluate(() => window.pollenNotes)).toBe(1);
});

test("a sound startup failure is reported without disabling the scene", async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class {
      constructor() { throw new Error("Audio unavailable"); }
    };
  });
  await page.goto(`${base}/living-foundation.html`);
  const sound = page.getByRole("button", { name: "Pollen sound" });
  await sound.click();
  await expect(page.locator("[data-sound-status]")).toHaveText("Pollen sound is unavailable.");
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await page.locator("[data-foundation]").click();
  await expect(page.locator("[data-foundation]")).toHaveAttribute("data-interactions", "1");
});

test("enabling reduced motion finishes active growth", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = matchMedia(query);
      if (query === "(prefers-reduced-motion: reduce)") {
        let matches = false;
        Object.defineProperty(media, "matches", { get: () => matches });
        window.enableReducedMotion = () => {
          matches = true;
          media.dispatchEvent(new Event("change"));
        };
      }
      return media;
    };
  });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  await scene.evaluate((element) => {
    element.addEventListener("pointerup", () => {
      window.stateBeforeReducedMotion = element.dataset.state;
      window.enableReducedMotion();
    }, { once: true });
  });
  await scene.click();
  expect(await page.evaluate(() => window.stateBeforeReducedMotion)).toBe("growing");
  await expect(scene).toHaveAttribute("data-state", "settled");
  expect(Number(await scene.getAttribute("data-segments"))).toBeGreaterThan(9);
});

test("a later touch can grow from an earlier branch", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  const bounds = await scene.boundingBox();
  const position = { x: bounds.width * 0.6, y: bounds.height * 0.55 };
  await scene.click({ position });
  await expect(scene).toHaveAttribute("data-origin", "foundation");
  const firstSegments = Number(await scene.getAttribute("data-segments"));
  await scene.click({ position });
  await expect(scene).toHaveAttribute("data-origin", "growth");
  expect(Number(await scene.getAttribute("data-segments"))).toBeGreaterThan(firstSegments);
});

test("the optional fire can be discovered by keyboard and reset", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/living-foundation.html`);
  const scene = page.locator("[data-foundation]");
  const wood = page.getByRole("button", { name: "Loose wood" });
  const hearth = page.locator("[data-hearth]");
  await hearth.focus();
  await page.keyboard.press("Enter");
  await expect(scene).toHaveAttribute("data-fire", "empty");
  for (let i = 0; i < 2; i++) {
    await wood.focus();
    await page.keyboard.press("Enter");
    await expect(scene).toHaveAttribute("data-fire", "carrying");
    await expect(hearth).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(scene).toHaveAttribute("data-fire", "wood");
  }
  await expect(wood).toBeHidden();
  await expect(hearth).toHaveAccessibleName("A hollow with wood and a glowing mote");
  const before = await page.locator("[data-material]").screenshot();
  await page.keyboard.press("Enter");
  await expect(scene).toHaveAttribute("data-fire", "lit");
  await expect(hearth).toHaveAccessibleName("A small fire");
  expect((await page.locator("[data-material]").screenshot()).equals(before)).toBe(false);
  await expect(scene).toHaveAttribute("data-interactions", "0");
  await page.getByRole("button", { name: "RESET" }).click();
  await expect(scene).toHaveAttribute("data-fire", "empty");
  await expect(wood).toBeVisible();
});

test("without WebGL the simplified view remains usable and is identified honestly", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl" ? null : getContext.call(this, type, ...args);
    };
  });
  await page.goto(`${base}/living-foundation.html`);
  await expect(page.getByRole("status")).toHaveText("3D rendering unavailable. Showing a simplified view.");
  await page.locator("[data-foundation]").click();
  await expect(page.locator("[data-foundation]")).toHaveAttribute("data-interactions", "1");
});

test.describe("touch input", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("successive taps grow the same local scene", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${base}/living-foundation.html`);
    const scene = page.locator("[data-foundation]");
    await scene.tap({ position: { x: 90, y: 300 } });
    await scene.tap({ position: { x: 200, y: 400 } });
    await expect(scene).toHaveAttribute("data-interactions", "2");
    await expect(scene).toHaveAttribute("data-state", "settled");
    await page.getByRole("button", { name: "Move forward" }).tap();
    await expect(scene).not.toHaveAttribute("data-camera", "0.00,0.00,0.20");
  });
});
