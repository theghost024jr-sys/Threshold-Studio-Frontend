import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

let server;
let base;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const allowed = new Set([
      "/return-reflection-prototype.html",
      "/styles/return-reflection-prototype.css",
      "/scripts/return-reflection-prototype.js",
      "/world-map.html",
    ]);
    if (!allowed.has(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const content = await readFile(new URL(`..${path}`, import.meta.url));
      const contentType = path.endsWith(".css")
        ? "text/css; charset=utf-8"
        : path.endsWith(".js")
          ? "text/javascript; charset=utf-8"
          : "text/html; charset=utf-8";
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

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
]) {
  test(`prototype remains bounded and interactive at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      const original = CanvasRenderingContext2D.prototype.createRadialGradient;
      window.crossingSamples = [];
      CanvasRenderingContext2D.prototype.createRadialGradient = function (...args) {
        if (document.querySelector(".instrument")?.dataset.state === "crossing") {
          window.crossingSamples.push(args[0]);
        }
        return original.apply(this, args);
      };
    });
    await page.goto(`${base}/return-reflection-prototype.html`);

    await expect(page).toHaveTitle("Return Reflection Prototype · Threshold");
    await expect(page.locator(".prototype-boundary")).toContainText("does not record decay");
    await expect(page.locator(".prototype-boundary")).toContainText("or claim Engine authority");
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "idle");
    await expect(page.getByRole("button", { name: "Reflect through slit" })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const strand = page.getByRole("button", { name: "Trace a strand relation in the Hub" });
    await strand.click();
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "tracing");
    await expect(strand).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-slit-reading]")).toHaveText("Trace held");
    await expect(page.getByRole("button", { name: "Reflect through slit" })).toBeEnabled();

    const instrument = await page.locator(".instrument").boundingBox();
    await page.mouse.move(instrument.x + instrument.width * 0.42, instrument.y + instrument.height * 0.48);
    await page.mouse.move(instrument.x + instrument.width * 0.58, instrument.y + instrument.height * 0.52, { steps: 5 });
    await page.getByRole("button", { name: "Reflect through slit" }).click();

    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "crossing");
    const crossingBounds = await page.locator(".instrument").boundingBox();
    expect(crossingBounds.y + crossingBounds.height * 0.5).toBeGreaterThanOrEqual(0);
    expect(crossingBounds.y + crossingBounds.height * 0.7).toBeLessThanOrEqual(viewport.height);
    await expect(page.getByRole("button", { name: "Reflect through slit" })).toBeDisabled();
    await expect(page.locator("[data-return-reading]")).toHaveText("No visual material received");
    await expect(page.locator(".compost-field i")).toHaveCount(0);
    await expect(strand).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-slit]")).toHaveAttribute("data-phase", "crossing");
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
    const samples = await page.evaluate(() => window.crossingSamples);
    expect(samples.some((x) => x < instrument.width * 0.5)).toBe(true);
    expect(samples.some((x) => x > instrument.width * 0.5)).toBe(true);
    await expect(strand).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-hub-reading]")).toHaveText("Original relation remains in place");
    await expect(page.locator("[data-return-reading]")).toContainText("not authoritative");
    await expect(page.locator(".compost-field i")).toHaveCount(12);
    await page.getByRole("button", { name: "Clear visual trace" }).click();
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "idle");
    await expect(page.locator(".compost-field i")).toHaveCount(0);
  });
}

test("idle readings agree on initial load and after reset", async ({ page }) => {
  await page.goto(`${base}/return-reflection-prototype.html`);

  const expectIdleReadings = async () => {
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "idle");
    await expect(page.locator("[data-slit]")).toHaveAttribute("data-phase", "idle");
    await expect(page.locator("[data-slit]")).toHaveAttribute("aria-label", "The slit is idle");
    await expect(page.locator("[data-slit-reading]")).toHaveText("No trace");
    await expect(page.locator("[data-trace-reading]")).toHaveText("Select a relation in the Hub, then move it through the slit.");
    await expect(page.locator("[data-hub-reading]")).toHaveText("Three relations held in soil");
    await expect(page.locator("[data-reflection-reading]")).toHaveText("Unresolved reflection");
    await expect(page.locator("[data-return-reading]")).toHaveText("No visual material received");
  };

  await expectIdleReadings();
  await page.getByRole("button", { name: "Trace a strand relation in the Hub" }).click();
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "tracing");
  await page.getByRole("button", { name: "Reflect through slit" }).click();
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
  await page.getByRole("button", { name: "Clear visual trace" }).click();
  await expectIdleReadings();
});

test("reset interrupts crossing and allows another reflection", async ({ page }) => {
  await page.goto(`${base}/return-reflection-prototype.html`);
  const instrument = page.locator(".instrument");
  const strand = page.getByRole("button", { name: "Trace a strand relation in the Hub" });
  const memory = page.getByRole("button", { name: "Trace a memory relation in the Hub" });
  const cross = page.getByRole("button", { name: "Reflect through slit" });

  await strand.click();
  await cross.click();
  await expect(instrument).toHaveAttribute("data-state", "crossing");
  await memory.dispatchEvent("click");
  await cross.dispatchEvent("click");
  await expect(strand).toHaveAttribute("aria-pressed", "true");
  await expect(memory).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Clear visual trace" }).click();
  await expect(instrument).toHaveAttribute("data-state", "idle");
  await page.waitForTimeout(1700);
  await expect(instrument).toHaveAttribute("data-state", "idle");
  await expect(page.locator("[data-return-reading]")).toHaveText("No visual material received");
  await expect(page.locator(".compost-field i")).toHaveCount(0);

  await memory.click();
  await cross.click();
  await expect(instrument).toHaveAttribute("data-state", "reflected");
  await expect(memory).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".compost-field i")).toHaveCount(12);
  await strand.click();
  await expect(instrument).toHaveAttribute("data-state", "tracing");
  await expect(page.locator(".compost-field i")).toHaveCount(0);
  await cross.click();
  await expect(instrument).toHaveAttribute("data-state", "reflected");
  await expect(page.locator(".compost-field i")).toHaveCount(12);
});

test("keyboard can trace, reflect, and reset without persistence", async ({ page }) => {
  await page.addInitScript(() => {
    const originalSetItem = Storage.prototype.setItem;
    window.prototypeWrites = 0;
    Storage.prototype.setItem = function (...args) {
      window.prototypeWrites += 1;
      return originalSetItem.apply(this, args);
    };
  });
  await page.goto(`${base}/return-reflection-prototype.html`);

  const start = page.getByRole("button", { name: "Trace fading relation" });
  await start.focus();
  await start.press("Enter");
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "tracing");
  for (let index = 0; index < 10; index += 1) await page.keyboard.press("ArrowRight");
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
  await page.keyboard.press("Home");
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "idle");
  await expect(start).toBeFocused();
  expect(await page.evaluate(() => window.prototypeWrites)).toBe(0);
});

test("reduced motion preserves the same local state changes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/return-reflection-prototype.html`);
  await page.getByRole("button", { name: "Trace fading relation" }).click();
  await page.evaluate(() => {
    window.observedStates = [];
    const instrument = document.querySelector(".instrument");
    new MutationObserver((mutations) => {
      for (const mutation of mutations) window.observedStates.push(mutation.oldValue);
    }).observe(instrument, { attributes: true, attributeFilter: ["data-state"], attributeOldValue: true });
  });
  await page.getByRole("button", { name: "Reflect through slit" }).click();

  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
  await expect(page.locator("[data-reflection-reading]")).toHaveText("One local trace crossed");
  await expect(page.locator(".compost-field i")).toHaveCount(12);
  await expect(page.locator(".compost-field i").last()).toHaveCSS("animation-name", "none");
  expect(await page.evaluate(() => window.observedStates)).not.toContain("crossing");
});

test("enabling reduced motion during a crossing completes the local reflection", async ({ page }) => {
  await page.goto(`${base}/return-reflection-prototype.html`);
  await page.getByRole("button", { name: "Trace fading relation" }).click();
  await page.getByRole("button", { name: "Reflect through slit" }).click();
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "crossing");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
  await expect(page.locator(".compost-field i")).toHaveCount(12);
});

test.describe("touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("select and reflect a relationship", async ({ page }) => {
    await page.goto(`${base}/return-reflection-prototype.html`);
    const root = page.getByRole("button", { name: "Trace a root relation in the Hub" });
    await root.tap();
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "tracing");
    await page.getByRole("button", { name: "Reflect through slit" }).tap();
    await expect(page.locator(".instrument")).toHaveAttribute("data-state", "reflected");
    await expect(root).toHaveAttribute("aria-pressed", "true");
  });
});

