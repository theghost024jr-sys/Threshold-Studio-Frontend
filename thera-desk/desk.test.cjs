const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const deskUrl = pathToFileURL(path.join(__dirname, "index.html")).href;

test("mock conversations persist, stop honestly, and export without network requests", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const remoteRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith("file:")) remoteRequests.push(request.url());
  });
  try {
    await page.goto(deskUrl);
    const input = page.getByRole("textbox", { name: "Your message" });
    await input.fill("  First thought  ");
    await page.getByRole("button", { name: "Send" }).click();
    await page.locator("#activity.processing").waitFor();
    await page.locator(".mock-label").waitFor({ timeout: 5000 });
    assert.equal(await page.locator("#source code").innerText(), "EXAMPLE ONLY\\fictional-notebook.md");

    await page.reload();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /First thought/ }).click();
    await page.locator("#thread").getByText("First thought", { exact: true }).waitFor();
    await page.locator(".mock-label").waitFor();
    await page.getByRole("button", { name: "New conversation" }).click();
    await input.fill("A second thought");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByRole("button", { name: "Stop request" }).click();
    await page.getByText("Mock request stopped. No response was generated.").waitFor();

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history" }).click();
    const download = await downloading;
    const data = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.equal(data.conversations.length, 2);
    assert.deepEqual(data.messages.map((message) => message.role), ["james", "mock", "james", "system"]);
    assert.equal(data.messages[0].text, "  First thought  ");
    assert.ok(data.messages.every((message) => message.timestamp));

    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.getByRole("button", { name: "Export history" }).isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 211, height: 655 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteRequests, []);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("storage failure is visible and disables sending", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        value: { open() { throw new Error("test storage failure"); } }
      });
    });
    await page.goto(deskUrl);
    await page.getByRole("alert").getByText(/storage is unavailable/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Send" }).isDisabled());
  } finally {
    await context.close();
    await browser.close();
  }
});
