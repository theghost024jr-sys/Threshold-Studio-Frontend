import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
let server;
let baseUrl;
let serverOutput = "";

test.beforeAll(async () => {
  const port = await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port: available } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(available));
    });
  });
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [
    "website/portal/node_modules/vite/bin/vite.js",
    "website/portal",
    "--config", "website/portal/vite.config.js",
    "--host", "127.0.0.1",
    "--port", String(port),
    "--strictPort",
  ], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", (chunk) => { serverOutput += chunk; });
  server.stderr.on("data", (chunk) => { serverOutput += chunk; });

  await expect.poll(async () => {
    if (server.exitCode !== null) throw new Error(`Preview server exited: ${serverOutput}`);
    try {
      return (await fetch(`${baseUrl}/portal/lantern`)).ok;
    } catch {
      return false;
    }
  }, { timeout: 15_000 }).toBe(true);
});

test.afterAll(() => {
  if (server) server.kill();
});

test("the base turns the lantern while pulling changes the flame independently", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${baseUrl}/portal/lantern`);
  const turn = page.getByRole("button", { name: "Turn the lantern" });
  await expect(turn).toBeEnabled({ timeout: 15_000 });
  const canvas = page.locator(".lantern-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  const status = page.locator(".lantern-sr-only");

  await page.mouse.click(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.66);
  await expect(status).toHaveText("Lantern turned 1 time.");
  await page.mouse.click(bounds.x + bounds.width * 0.15, bounds.y + bounds.height * 0.3);
  await expect(status).toHaveText("Lantern turned 1 time.");

  await page.mouse.move(bounds.x + bounds.width * 0.2, bounds.y + bounds.height * 0.35);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height * 0.55);
  await page.mouse.up();
  await expect(status).toHaveText("Lantern turned 1 time.");
  await page.getByText("Move the light without dragging").click();
  await expect(page.getByRole("slider", { name: "Across the path" })).not.toHaveValue("0");
  await expect(page.getByRole("slider", { name: "Along the path" })).not.toHaveValue("0");

  await turn.focus();
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("Lantern turned 2 times.");
});

test("turning the base visibly spins the lantern and changes the clearing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`${baseUrl}/portal/lantern`);
  await expect(page.getByRole("button", { name: "Turn the lantern" })).toBeEnabled({ timeout: 15_000 });
  const canvas = page.locator(".lantern-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  const clip = {
    x: bounds.x + bounds.width * 0.35,
    y: bounds.y + bounds.height * 0.14,
    width: bounds.width * 0.3,
    height: bounds.height * 0.3,
  };
  const forestClip = {
    x: bounds.x + bounds.width * 0.65,
    y: bounds.y + bounds.height * 0.6,
    width: bounds.width * 0.15,
    height: bounds.height * 0.2,
  };
  const before = await page.screenshot({ clip });
  const forestBefore = await page.screenshot({ clip: forestClip });
  await page.mouse.click(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.66);
  await page.waitForTimeout(600);
  const during = await page.screenshot({ clip });
  const forestDuring = await page.screenshot({ clip: forestClip });
  await page.waitForTimeout(600);
  const later = await page.screenshot({ clip });
  expect(during.equals(before)).toBe(false);
  expect(later.equals(during)).toBe(false);
  expect(forestDuring.equals(forestBefore)).toBe(false);
});

test("the viewpoint changes the scene without changing flame or turn controls", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${baseUrl}/portal/lantern`);
  const turn = page.getByRole("button", { name: "Turn the lantern" });
  await expect(turn).toBeEnabled({ timeout: 15_000 });
  const viewpoint = page.getByRole("slider", { name: "Viewpoint" });
  const canvas = page.locator(".lantern-canvas");
  await page.getByText("Move the light without dragging").click();
  const across = page.getByRole("slider", { name: "Across the path" });
  await across.fill("0.4");
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const straight = await canvas.screenshot();

  await viewpoint.fill("35");
  await expect(viewpoint).toHaveAttribute("aria-valuetext", "35 degrees right");
  await page.waitForTimeout(200);
  const side = await canvas.screenshot();
  expect(side.equals(straight)).toBe(false);
  await expect(across).toHaveValue("0.4");

  await viewpoint.focus();
  await page.keyboard.press("Home");
  await expect(viewpoint).toHaveValue("-35");
  await expect(viewpoint).toHaveAttribute("aria-valuetext", "35 degrees left");
  await turn.click();
  await expect(page.locator(".lantern-sr-only")).toHaveText("Lantern turned 1 time.");
  await expect(across).toHaveValue("0.4");
});

test("the Lantern casts a visible shadow into the existing clearing", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  try {
    const withShadow = await context.newPage();
    await withShadow.goto(`${baseUrl}/portal/lantern`);
    await expect(withShadow.getByRole("button", { name: "Turn the lantern" })).toBeEnabled({ timeout: 15_000 });
    await withShadow.waitForTimeout(200);
    const shadow = await withShadow.locator(".lantern-canvas").screenshot();

    const withoutShadow = await context.newPage();
    let replaced = false;
    await withoutShadow.route("**/src/pages/Lantern.jsx*", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      const original = "if (object.isMesh) object.castShadow = true;";
      expect(body).toContain(original);
      replaced = true;
      await route.fulfill({ response, body: body.replace(original, "if (object.isMesh) object.castShadow = false;") });
    });
    await withoutShadow.goto(`${baseUrl}/portal/lantern`);
    await expect(withoutShadow.getByRole("button", { name: "Turn the lantern" })).toBeEnabled({ timeout: 15_000 });
    await withoutShadow.waitForTimeout(200);
    const noShadow = await withoutShadow.locator(".lantern-canvas").screenshot();
    expect(replaced).toBe(true);
    expect(shadow.equals(noShadow)).toBe(false);
  } finally {
    await context.close();
  }
});

test("the handle responds to a turn, settles, and stays still with reduced motion", async ({ page }) => {
  test.setTimeout(60_000);
  let instrumented = false;
  await page.route("**/src/pages/Lantern.jsx*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const original = "if (handle) handleBaseRotation = handle.quaternion.clone();";
    expect(body).toContain(original);
    instrumented = true;
    await route.fulfill({
      response,
      body: body.replace(original, "if (handle) { handleBaseRotation = handle.quaternion.clone(); window.__testLanternHandle = handle; }"),
    });
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`${baseUrl}/portal/lantern`);
  const turn = page.getByRole("button", { name: "Turn the lantern" });
  await expect(turn).toBeEnabled({ timeout: 15_000 });
  expect(instrumented).toBe(true);

  const handleOffset = () => page.evaluate(() => Math.abs(window.__testLanternHandle.quaternion.y));
  await turn.click();
  await expect.poll(handleOffset, { timeout: 10_000 }).toBeGreaterThan(0.03);
  await expect.poll(handleOffset, { timeout: 15_000 }).toBeLessThan(0.005);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await turn.click();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await handleOffset()).toBeLessThan(0.00001);
  await expect(page.locator(".lantern-sr-only")).toHaveText("Lantern turned 2 times.");
});

test.describe("Lantern touch hit area", () => {
  test.use({ hasTouch: true });

  for (const viewport of [
    { name: "portrait", width: 390, height: 844 },
    { name: "landscape", width: 844, height: 390 },
  ]) {
    test(`touch tap at the base turns in ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${baseUrl}/portal/lantern`);
      await expect(page.getByRole("button", { name: "Turn the lantern" })).toBeEnabled({ timeout: 15_000 });

      const canvas = page.locator(".lantern-canvas");
      await canvas.scrollIntoViewIfNeeded();
      const bounds = await canvas.boundingBox();
      const status = page.locator(".lantern-sr-only");

      await page.touchscreen.tap(
        bounds.x + bounds.width * 0.5,
        bounds.y + bounds.height * 0.66,
      );
      await expect(status).toHaveText("Lantern turned 1 time.");

      await page.touchscreen.tap(
        bounds.x + bounds.width * 0.15,
        bounds.y + bounds.height * 0.3,
      );
      await expect(status).toHaveText("Lantern turned 1 time.");
    });

    test(`viewpoint remains usable in ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${baseUrl}/portal/lantern`);
      await expect(page.getByRole("button", { name: "Turn the lantern" })).toBeEnabled({ timeout: 15_000 });
      const viewpoint = page.getByRole("slider", { name: "Viewpoint" });
      await viewpoint.fill("35");
      await expect(viewpoint).toHaveAttribute("aria-valuetext", "35 degrees right");
      const canvas = page.locator(".lantern-canvas");
      await canvas.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const bounds = await canvas.boundingBox();
      await page.touchscreen.tap(
        bounds.x + bounds.width * (viewport.name === "portrait" ? 0.4 : 0.46),
        bounds.y + bounds.height * 0.66,
      );
      await expect(page.locator(".lantern-sr-only")).toHaveText("Lantern turned 1 time.");
      await page.getByRole("button", { name: "Turn the lantern" }).tap();
      await expect(page.locator(".lantern-sr-only")).toHaveText("Lantern turned 2 times.");
    });
  }
});
