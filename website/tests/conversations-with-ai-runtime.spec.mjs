import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

const assets = new Map([
  ["/conversations-with-ai.html", "text/html"],
  ["/naming-of-kaelen.html", "text/html"],
  ["/interaction-state-model.html", "text/html"],
  ["/assets/conversations/threshold-interaction-state-model.png", "image/png"],
  ["/When%20a%20Simple%20Question%20Becomes%20an%20Architecture%20Problem.html", "text/html"],
  ["/Story%20CSS.css", "text/css"],
  ["/Chickpeas%20%26%20Greens%20HTML.html", "text/html"],
  ["/Chickpeas%20%26%20Greens%20CSS.css", "text/css"],
  ["/assets/conversations/chickpeas-and-greens.svg", "image/svg+xml"],
  ["/scripts/conversations-with-ai.js", "text/javascript"],
  ["/styles/conversations-with-ai.css", "text/css"],
  ["/assets/entry/threshold-logo.svg", "image/svg+xml"],
  ...["cave-entrance", "cave", "court", "kaelen", "vault", "process", "ethyl", "architecture"]
    .map((name) => [`/assets/conversations/${name}.jpg`, "image/jpeg"]),
]);
let server;
let base;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (!assets.has(path)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const content = await readFile(new URL(`..${path}`, import.meta.url));
      response.writeHead(200, { "Content-Type": assets.get(path) }).end(content);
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
  test(`the interaction model opens, survives refresh, and returns at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/conversations-with-ai.html`);
    await page.getByRole("button", { name: "Architecture" }).click();
    await page.getByRole("link", { name: "View the diagram" }).click();
    await expect(page).toHaveURL(`${base}/interaction-state-model.html`);
    await expect(page.getByRole("heading", { name: "Threshold \u2013 Interaction State Model" })).toBeVisible();
    const diagram = page.locator(".model-image img");
    await expect(diagram).toBeVisible();
    expect(await diagram.evaluate((image) => image.complete && image.naturalWidth === 1152)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.reload();
    await expect(diagram).toBeVisible();
    await page.getByRole("link", { name: "Conversations With AI" }).click();
    await expect(page).toHaveURL(`${base}/conversations-with-ai.html`);
  });
}

for (const width of [390, 1280]) {
  test(`the Chickpeas thumbnail filters, opens its story, and returns at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/conversations-with-ai.html`);
    await page.getByRole("button", { name: "Humor" }).click();
    const thumbnail = page.getByRole("link", { name: "Read Chickpeas & Greens" });
    await expect(thumbnail).toBeVisible();
    expect(await thumbnail.locator("img").evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
    await thumbnail.click();
    await expect(page).toHaveURL(`${base}/Chickpeas%20%26%20Greens%20HTML.html`);
    await expect(page.getByRole("heading", { name: "Chickpeas & Greens", level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Back to the stories" }).click();
    await expect(page).toHaveURL(`${base}/conversations-with-ai.html`);
  });
}

for (const width of [390, 1280]) {
  test(`the thumbnail opens the story and returns to the collection at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/conversations-with-ai.html`);
    await page.getByRole("link", { name: "Read The Naming of Kaelen" }).click();
    await expect(page).toHaveURL(`${base}/naming-of-kaelen.html`);
    await expect(page.getByRole("heading", { name: "The Naming of Kaelen", level: 1 })).toBeVisible();
    await expect(page.locator(".cwa-story-page__header img")).toBeVisible();
    expect(await page.locator(".cwa-story-page__header img").evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Back to Stories" }).click();
    await expect(page).toHaveURL(`${base}/conversations-with-ai.html`);
  });
}

for (const width of [390, 1280]) {
  test(`the Architecture thumbnail opens its styled story at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${base}/conversations-with-ai.html`);
    await page.getByRole("button", { name: "Architecture" }).click();
    await page.getByRole("link", { name: "Read When a Simple Question Becomes an Architecture Problem" }).click();
    await expect(page).toHaveURL(`${base}/When%20a%20Simple%20Question%20Becomes%20an%20Architecture%20Problem.html`);
    await expect(page.getByRole("heading", { name: "When a Simple Question Becomes an Architecture Problem", level: 1 })).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(9, 11, 13)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("link", { name: "Back to Conversations with AI" }).click();
    await expect(page).toHaveURL(`${base}/conversations-with-ai.html`);
  });
}

test("collection filters and search still work without reading-mode controls", async ({ page }) => {
  await page.goto(`${base}/conversations-with-ai.html`);
  const kaelen = page.locator("[data-archive-card]").filter({ hasText: "The Naming of Kaelen" });
  await page.getByRole("button", { name: "Characters" }).click();
  await expect(kaelen).toBeVisible();
  await page.getByLabel("Search conversations").fill("not a match");
  await expect(kaelen).toBeHidden();
  await expect(page.locator(".cwa-empty")).toBeVisible();
  await page.getByLabel("Search conversations").fill("Kaelen");
  await expect(kaelen).toBeVisible();
  await page.getByRole("button", { name: "Court" }).click();
  await expect(kaelen).toBeHidden();
  await page.getByLabel("Search conversations").fill("");
  await expect(page.locator("[data-category='court']")).toBeVisible();
});

test("reading modes and legacy story links reach the correct registers", async ({ page }) => {
  for (const fragment of ["kaelen-story", "kaelen-receipts"]) {
    await page.goto(`${base}/conversations-with-ai.html#${fragment}`);
    await expect(page).toHaveURL(`${base}/naming-of-kaelen.html#${fragment}`);
    await expect(page.locator(`#${fragment}`)).toBeVisible();
  }
  await page.getByRole("button", { name: "Receipts only" }).click();
  await expect(page.locator("#kaelen-story")).toBeHidden();
  await page.getByRole("link", { name: "Back to story" }).click();
  await expect(page.locator("#kaelen-story")).toBeVisible();
  await page.getByRole("button", { name: "Story only" }).click();
  await expect(page.locator("#kaelen-receipts")).toBeHidden();
  await page.getByRole("link", { name: "Jump to companion record" }).click();
  await expect(page.locator("#kaelen-receipts")).toBeVisible();
});

test("both registers and the thumbnail link remain usable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${base}/conversations-with-ai.html#kaelen-receipts`);
    await page.getByRole("link", { name: "Read The Naming of Kaelen" }).click();
    await expect(page.locator("#kaelen-story")).toBeVisible();
    await expect(page.locator("#kaelen-receipts")).toBeVisible();
  } finally {
    await context.close();
  }
});
