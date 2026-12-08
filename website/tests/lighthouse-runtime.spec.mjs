import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

let server;
let base;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (!["/Lighthouse.html", "/world-map.html"].includes(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const content = await readFile(new URL(`..${path}`, import.meta.url));
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(content);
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

for (const width of [390, 1280]) {
  test(`atlas entry and four perspectives remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/world-map.html`);
    await page.getByRole("link", { name: /The Lighthouse That Got Tired of Being Right/ }).click();
    await expect(page).toHaveURL(`${base}/Lighthouse.html`);
    await page.reload();
    await expect(page).toHaveTitle("The Lighthouse That Got Tired of Being Right");
    for (const [name, clicks] of [
      ["Explore the lighthouse light", 4],
      ["Explore the damaged cog", 3],
      ["Explore the lightkeeper's logbook", 4],
      ["Explore the sailor's boat", 3],
    ]) {
      for (let i = 0; i < clicks; i++) await page.getByRole("button", { name }).click();
    }
    await expect(page.locator("#ending")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "World Map" }).click();
    await expect(page).toHaveURL(`${base}/world-map.html`);
  });
}

test("the story remains usable when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl" || type === "experimental-webgl") return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(`${base}/Lighthouse.html`);
  const boat = page.getByRole("button", { name: "Explore the sailor's boat" });
  for (let i = 0; i < 3; i++) await boat.click();
  await expect(page.locator(".place--sailor .voice")).toContainText("Lightning does not hesitate");
});
