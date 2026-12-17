import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

let server;
let base;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const allowed = new Set([
      "/shader-laboratory.html",
      "/styles/shader-laboratory.css",
      "/scripts/shader-laboratory.js",
    ]);
    if (!allowed.has(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(new URL(`..${path}`, import.meta.url));
      const contentType = path.endsWith(".css")
        ? "text/css; charset=utf-8"
        : path.endsWith(".js")
          ? "text/javascript; charset=utf-8"
          : "text/html; charset=utf-8";
      response.writeHead(200, { "Content-Type": contentType }).end(body);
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
  test(`laboratory renders and stays bounded at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/shader-laboratory.html`);

    await expect(page).toHaveTitle("Threshold Shader Laboratory");
    await expect(page.locator(".license-note")).toContainText("original Threshold GLSL");
    await expect(page.locator("[data-render-status]")).toHaveText("Live");
    await expect.poll(() => page.locator("#shader-canvas").evaluate((canvas) => canvas.width)).toBeGreaterThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator("[data-fps]")).not.toHaveText("--");
  });
}

test("presets, controls, pause, editor, compile error, and restore work locally", async ({ page }) => {
  await page.goto(`${base}/shader-laboratory.html`);
  const canvas = page.locator("#shader-canvas");
  await expect(canvas).toBeVisible();

  await page.locator("[data-preset]").selectOption("fib");
  await expect(page.locator("[data-output=pressure]")).toHaveText("0.38");
  await expect(page.locator("[data-preset-note]")).toContainText("Concentric growth");

  await page.locator("[data-control=intensity]").fill("0.95");
  await expect(page.locator("[data-output=intensity]")).toHaveText("0.95");
  await page.getByRole("button", { name: "Pause shader animation" }).click();
  await expect(page.getByRole("button", { name: "Resume shader animation" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Edit GLSL" }).click();
  const source = page.locator("[data-fragment-source]");
  await source.fill("precision highp float; void main() { not_valid }");
  await page.getByRole("button", { name: "Compile shader" }).click();
  await expect(page.locator("[data-compile-status]")).toHaveAttribute("data-state", "error");
  await page.getByRole("button", { name: "Restore preset" }).click();
  await expect(page.locator("[data-compile-status]")).toContainText("loaded");
});

test("GLSL 300 ES source is converted locally without being stored as a preset", async ({ page }) => {
  await page.goto(`${base}/shader-laboratory.html`);
  await page.getByRole("button", { name: "Edit GLSL" }).click();
  await page.locator("[data-fragment-source]").fill(`
#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
out vec4 fragColor;
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  fragColor = vec4(uv, 0.35 + 0.1 * sin(u_time), 1.0);
}`);
  await page.getByRole("button", { name: "Compile shader" }).click();
  await expect(page.locator("[data-compile-status]")).toHaveText("Compiled successfully.");
  await expect(page.locator("[data-preset]")).toHaveValue("ocean");
  await page.getByRole("button", { name: "Restore preset" }).click();
  await expect(page.locator("[data-fragment-source]")).not.toContainText("#version 300 es");
});

test("reduced motion starts paused and WebGL fallback remains honest", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/shader-laboratory.html`);
  await expect(page.getByRole("button", { name: "Resume shader animation" })).toHaveAttribute("aria-pressed", "true");

  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl" ? null : original.call(this, type, ...args);
    };
  });
  await page.reload();
  await expect(page.locator("[data-fallback]")).toBeVisible();
  await expect(page.locator("[data-render-status]")).toHaveText("WebGL unavailable");
});
