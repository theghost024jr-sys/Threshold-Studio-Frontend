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
  await expect(turn).toBeEnabled();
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
  await expect(page.getByRole("button", { name: "Turn the lantern" })).toBeEnabled();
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
