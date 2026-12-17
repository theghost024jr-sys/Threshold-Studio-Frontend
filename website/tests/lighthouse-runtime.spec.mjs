import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

let server;
let base;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (!["/Lighthouse.html", "/world-map.html", "/assets/images/lighthouse-fractal-sea.png"].includes(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const content = await readFile(new URL(`..${path}`, import.meta.url));
      const contentType = path.endsWith(".png") ? "image/png" : "text/html; charset=utf-8";
      response.writeHead(200, { "Content-Type": contentType }).end(content);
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

for (const width of [320, 390, 1280]) {
  test(`atlas entry and four perspectives remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/world-map.html`);
    await page.getByRole("link", { name: /The Lighthouse That Got Tired of Being Right/ }).click();
    await expect(page).toHaveURL(`${base}/Lighthouse.html`);
    await page.reload();
    await expect(page).toHaveTitle("The Lighthouse That Got Tired of Being Right");
    await expect(page.locator(".place--lighthouse")).toHaveClass(/is-visible/);
    await expect(page.locator(".place--cog .gear-neighbor")).toHaveCSS("animation-play-state", "paused");
    await expect(page.locator(".place--lighthouse .history-rail__position")).toHaveText("0 / 9");
    const panels = await page.locator(".place").evaluateAll((places) => places.map((place) => ({
      top: place.offsetTop,
      height: place.offsetHeight,
      objectLeft: place.querySelector(".object").getBoundingClientRect().left,
      objectRight: place.querySelector(".object").getBoundingClientRect().right,
    })));
    expect(panels).toHaveLength(4);
    for (let index = 0; index < panels.length; index += 1) {
      expect(panels[index].height).toBeCloseTo(800, 0);
      expect(panels[index].top).toBe(index * panels[index].height);
      expect(panels[index].objectRight).toBeGreaterThan(0);
      expect(panels[index].objectLeft).toBeLessThan(width);
    }
    const names = [
      "Explore the lighthouse light",
      "Explore the cog",
      "Explore the lightkeeper's logbook",
      "Explore the sailor's boat",
    ];
    for (let i = 0; i < 9; i++) await page.getByRole("button", { name: names[0] }).click();
    await expect(page.locator(".place--lighthouse")).toHaveAttribute("data-step", "8");
    await page.getByRole("button", { name: names[0] }).press("ArrowLeft");
    await expect(page.locator(".place--lighthouse")).toHaveAttribute("data-step", "7");
    await page.getByRole("button", { name: names[0] }).press("ArrowRight");
    await expect(page.locator(".place--lighthouse")).toHaveAttribute("data-step", "8");
    await expect(page.locator(".place--lighthouse .history-rail__position")).toHaveText("9 / 9");
    await expect(page.locator(".place--lighthouse .history-rail__mark.is-current")).toHaveCount(1);
    await expect(page.locator(".place--lighthouse .history-rail__mark.is-seen")).toHaveCount(9);
    await expect(page.locator("#world")).not.toHaveClass(/has-convergence/);
    await expect(page.locator("#ending")).toBeHidden();
    for (const name of names.slice(1)) {
      for (let i = 0; i < 9; i++) await page.getByRole("button", { name }).click();
    }
    await expect(page.locator("#world")).toHaveClass(/has-convergence/);
    await page.getByRole("button", { name: names[3] }).press("ArrowLeft");
    await page.getByRole("button", { name: names[3] }).press("ArrowLeft");
    await expect(page.locator(".place--sailor .voice")).toContainText("Lightning does not hesitate");
    await expect(page.locator(".place--keeper .voice")).toContainText("Fault corrected. Hesitation retained.");
    await expect(page.locator("#ending")).toBeVisible();
    await expect(page.locator("#ending")).toContainText("They kept the impact I made.");
    for (const voice of await page.locator(".place .voice").all()) {
      const bounds = await voice.boundingBox();
      const panel = await voice.locator("..").boundingBox();
      expect(bounds.y).toBeGreaterThanOrEqual(panel.y);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(panel.y + panel.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "World Map" }).click();
    await expect(page).toHaveURL(`${base}/world-map.html`);
  });
}

test("the Tesseract projection emerges in the full-page ocean panel", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/Lighthouse.html`);
  const sailor = page.getByRole("button", { name: "Explore the sailor's boat" });
  const oceanCanvas = page.locator(".sea-tesseract");
  const fractalSea = page.locator(".fractal-sea");
  const assetResponse = await page.request.get(`${base}/assets/images/lighthouse-fractal-sea.png`);
  expect(assetResponse.status()).toBe(200);
  await expect(fractalSea).toHaveCSS("background-image", /lighthouse-fractal-sea\.png/);
  await expect(oceanCanvas).toHaveCSS("opacity", "0");
  await sailor.click();
  await sailor.click();
  await sailor.click();
  await expect(page.locator(".place--sailor")).toHaveAttribute("data-step", "2");
  await expect(oceanCanvas).toHaveCSS("opacity", "0");
  await sailor.click();
  await expect(page.locator(".place--sailor")).toHaveAttribute("data-step", "3");
  await expect(oceanCanvas).toHaveCSS("opacity", "0.2");
  await expect(fractalSea).toHaveCSS("opacity", "0.2");
  await expect.poll(() => oceanCanvas.evaluate(canvas => canvas.width)).toBeGreaterThan(1);
  await page.waitForTimeout(100);
  const movingFrame = await oceanCanvas.evaluate(canvas => canvas.toDataURL());
  await page.waitForTimeout(100);
  expect(await oceanCanvas.evaluate(canvas => canvas.toDataURL())).not.toBe(movingFrame);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".place--sailor")).toHaveCSS("animation-name", "none");
  await page.waitForTimeout(100);
  const stillFrame = await oceanCanvas.evaluate(canvas => canvas.toDataURL());
  await page.waitForTimeout(100);
  expect(await oceanCanvas.evaluate(canvas => canvas.toDataURL())).toBe(stillFrame);
});

test("the sailor's boat, swells, and water share one sea phase", async ({ page }) => {
  await page.goto(`${base}/Lighthouse.html`);
  const scene = await page.locator(".place--sailor").evaluate((sailor) => {
    sailor.style.setProperty("transition", "none", "important");
    sailor.style.setProperty("--movement", "0", "important");
    const stormByStep = [];
    for (const step of [0, 3, 4, 7, 8]) {
      sailor.dataset.step = String(step);
      stormByStep.push(parseFloat(getComputedStyle(sailor).getPropertyValue("--storm-strength")));
    }
    sailor.dataset.step = "4";
    sailor.classList.add("is-settling");
    const stormDuringPause = parseFloat(getComputedStyle(sailor).getPropertyValue("--storm-strength"));
    sailor.style.setProperty("--storm-strength", "1", "important");
    sailor.style.setProperty("--sea-phase", "0deg", "important");
    const boatAtLowTide = getComputedStyle(sailor.querySelector(".boat")).transform;
    const swellAtLowTide = getComputedStyle(sailor.querySelector(".swell-foreground")).transform;
    sailor.style.setProperty("--sea-phase", "90deg", "important");
    return {
      stormByStep,
      stormDuringPause,
      boatAtLowTide,
      boatOnWave: getComputedStyle(sailor.querySelector(".boat")).transform,
      swellAtLowTide,
      swellOnWave: getComputedStyle(sailor.querySelector(".swell-foreground")).transform,
    };
  });
  expect(scene.stormByStep[0]).toBeLessThan(scene.stormByStep[1]);
  expect(scene.stormByStep[1]).toBeLessThan(scene.stormByStep[2]);
  expect(scene.stormByStep[2]).toBeGreaterThan(scene.stormByStep[3]);
  expect(scene.stormByStep[3]).toBeGreaterThan(scene.stormByStep[4]);
  expect(scene.stormDuringPause).toBe(scene.stormByStep[2]);
  expect(scene.boatOnWave).not.toBe(scene.boatAtLowTide);
  expect(scene.swellOnWave).not.toBe(scene.swellAtLowTide);
});

test("the sailor atmosphere is CSS-driven and settles under reduced motion", async ({ page }) => {
  await page.goto(`${base}/Lighthouse.html`);
  const sailor = page.getByRole("button", { name: "Explore the sailor's boat" });
  const atmosphere = page.locator(".sailor-atmosphere");
  await expect(atmosphere).toHaveCSS("animation-name", "threshold-sky-drift");
  await expect(atmosphere).toHaveCSS("opacity", "0.12");
  await sailor.click();
  await sailor.click();
  await sailor.click();
  await sailor.click();
  await expect(atmosphere).toHaveCSS("opacity", "0.2");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(atmosphere).toHaveCSS("animation-name", "none");
  await expect(atmosphere).toHaveCSS("opacity", "0.18");
});

test("movement shapes the sound and stillness silences it", async ({ page }) => {
    await page.addInitScript(() => {
      const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
      window.testAudio = { contexts: [], oscillators: [], gains: [] };
      window.AudioContext = class extends NativeAudioContext {
        constructor() {
          super();
          window.testAudio.contexts.push(this);
        }
        createOscillator() {
          const oscillator = super.createOscillator();
          window.testAudio.oscillators.push(oscillator);
          return oscillator;
        }
        createGain() {
          const gain = super.createGain();
          window.testAudio.gains.push(gain);
          return gain;
        }
      };
    });
    await page.goto(`${base}/Lighthouse.html`);
    const boat = page.getByRole("button", { name: "Explore the sailor's boat" });
    await boat.click();
    await expect.poll(() => page.evaluate(() => window.testAudio.contexts[0]?.state)).toBe("running");
    await page.locator(".place--sailor").evaluate(element => element.scrollIntoView({ block: "center" }));
    const panel = await page.locator(".place--sailor").boundingBox();
    await page.mouse.move(panel.x + panel.width * .2, panel.y + panel.height * .8);
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.testAudio.oscillators[0].frequency.value)) - 76 * 2 ** .19)).toBeLessThan(2);
    const firstPitch = await page.evaluate(() => window.testAudio.oscillators[0].frequency.value);
    await page.mouse.move(panel.x + panel.width * .8, panel.y + panel.height * .2);
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.testAudio.oscillators[0].frequency.value)) - firstPitch)).toBeGreaterThan(5);
    await expect.poll(() => page.evaluate(() => window.testAudio.gains[1].gain.value), { timeout: 3000 }).toBeLessThan(.001);
});

test("dragging an object moves through its history in either direction", async ({ page }) => {
  await page.goto(`${base}/Lighthouse.html`);
  const cog = page.getByRole("button", { name: "Explore the cog" });
  await cog.scrollIntoViewIfNeeded();
  await expect(page.locator(".place--cog")).toHaveClass(/is-visible/);
  await expect(page.locator(".place--cog .gear-neighbor")).toHaveCSS("animation-play-state", "running");
  const bounds = await cog.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".place--cog")).toHaveAttribute("data-step", "1");
  await page.mouse.move(x - 100, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".place--cog")).toHaveAttribute("data-step", "0");
});

test("jumping to the shared moment and aftermath does not unlock the final line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/Lighthouse.html`);
  for (const name of ["Explore the lighthouse light", "Explore the cog", "Explore the lightkeeper's logbook", "Explore the sailor's boat"]) {
    const object = page.getByRole("button", { name });
    for (let i = 0; i < 4; i++) {
      await object.scrollIntoViewIfNeeded();
      const bounds = await object.boundingBox();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 180, y, { steps: 4 });
      await page.mouse.up();
    }
  }
  await expect(page.locator("#world")).toHaveClass(/has-convergence/);
  await expect(page.locator("#ending")).toBeHidden();
});

test("a missing audio API is reported without blocking the story", async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = undefined;
    window.webkitAudioContext = undefined;
  });
  await page.goto(`${base}/Lighthouse.html`);
  await page.getByRole("button", { name: "Explore the cog" }).click();
  await expect(page.locator(".sound-status")).toContainText("Sound is unavailable");
  await expect(page.locator(".place--cog .voice")).toContainText("I was once two.");
});

test("the dimensional cog draws when revealed with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/Lighthouse.html`);
  const cog = page.getByRole("button", { name: "Explore the cog" });
  await expect(page.locator(".place--cog")).toHaveClass(/has-3d/);
  for (let i = 0; i < 6; i++) await cog.click();
  await expect.poll(() => page.locator(".cog-3d").evaluate(canvas => canvas.width)).toBeGreaterThan(1);
});

test("the story remains usable when WebGL is unavailable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl" || type === "experimental-webgl") return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(`${base}/Lighthouse.html`);
  const cog = page.getByRole("button", { name: "Explore the cog" });
  await cog.click();
  await expect(page.locator(".place--cog .voice")).toContainText("I was once two.");
  for (let i = 0; i < 5; i++) await cog.click();
  await expect(page.locator(".place--cog .voice")).toContainText("my teeth began to wear");
  await expect(page.locator(".place--cog")).not.toHaveClass(/has-3d/);
  await expect(page.locator(".gear-turn")).toHaveCSS("animation-name", "none");
});
