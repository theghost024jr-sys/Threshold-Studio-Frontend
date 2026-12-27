import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

let server;
let baseUrl;
let output = "";

test.beforeAll(async () => {
  const port = await new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close((error) => error ? reject(error) : resolvePort(port));
    });
  });
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [
    resolve("node_modules", "wrangler", "bin", "wrangler.js"),
    "pages", "dev", "website", "--port", String(port)
  ], {
    cwd: process.cwd(),
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  server.stdout.on("data", (chunk) => { output += chunk; });
  server.stderr.on("data", (chunk) => { output += chunk; });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${baseUrl}/living-foundation.html`)).ok) return;
    } catch {
      // Wait for the local server to start.
    }
    if (server.exitCode !== null) break;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error(`Local Pages server did not become ready: ${output}`);
});

test.afterAll(() => {
  if (server && !server.killed) server.kill();
});

test("the cave publication route serves and retains cave identity", async ({ page }) => {
  const response = await page.goto(`${baseUrl}/living-foundation.html`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/html");
  await expect(page).toHaveTitle("Living Foundation · Threshold Workshop");
  await expect(page.getByRole("heading", { name: /UNDER\s*GROWTH/i })).toBeVisible();
  const scene = page.getByRole("group", { name: "Living foundation cave" });
  await expect(scene).toHaveAttribute("data-camera", "0.00,0.00,0.20");
  await expect(page.locator("[data-render-status]")).toBeEmpty();
  await page.reload();
  await expect(page).toHaveTitle("Living Foundation · Threshold Workshop");
  await expect(page.getByRole("heading", { name: /UNDER\s*GROWTH/i })).toBeVisible();
  await expect(scene).toHaveAttribute("data-camera", "0.00,0.00,0.20");
});
