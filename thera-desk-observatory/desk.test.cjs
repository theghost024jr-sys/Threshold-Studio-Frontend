const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const deskUrl = pathToFileURL(path.join(__dirname, "index.html")).href;

test("completed simulated stream preserves evidence, context, statistics, and history", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!request.url().startsWith("file:")) externalRequests.push(request.url());
  });
  try {
    await page.goto(deskUrl);
    await page.getByRole("button", { name: "Use Fib Flower example" }).click();
    assert.equal(await page.getByRole("textbox", { name: "Your message" }).inputValue(), "What is a Fib Flower?");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator("#activity").getByText("Simulated vault retrieval in progress").waitFor();
    await page.locator("#elapsed").getByText("00:01").waitFor();
    await page.locator(".entry.mock .entry-body").waitFor({ timeout: 8000 });
    await page.locator(".request-status").getByText("Mock response completed. Model timings and token counts are unavailable.").waitFor({ timeout: 10000 });
    assert.equal(await page.locator(".trace").evaluate((element) => element.open), false);

    await page.getByRole("button", { name: "Inspect mock evidence" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("MOCK\\fib-flower-example.md", { exact: false }).waitFor();
    await dialog.getByText(/provides no information about Fib Flowers/).waitFor();
    await dialog.getByText(/3; matched: 1; included in hypothetical input: 1/).waitFor();
    await page.getByRole("button", { name: "Close details" }).click();
    await page.getByRole("button", { name: "Request details" }).click();
    await dialog.getByText(/Earlier messages sent to a model: none/).waitFor();
    await dialog.getByText(/input\/output tokens: unavailable/).waitFor();
    await page.getByRole("button", { name: "Close details" }).click();

    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /What is a Fib Flower/ }).click();
    await page.getByText("Simulation only: I cannot tell you what a Fib Flower is.", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Inspect mock evidence" }).click();
    await dialog.getByText(/fictional, not the vault/i).waitFor();
    await page.getByRole("button", { name: "Close details" }).click();
    await page.getByRole("textbox", { name: "Your message" }).fill("Unsent draft");
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByRole("alert").getByText(/contains a draft/).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Your message" }).inputValue(), "Unsent draft");
    await page.getByRole("textbox", { name: "Your message" }).fill("");

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history" }).click();
    const downloaded = JSON.parse(fs.readFileSync(await (await downloading).path(), "utf8"));
    assert.equal(downloaded.conversations.length, 1);
    assert.equal(downloaded.events.find((event) => event.type === "question").text, "What is a Fib Flower?");
    assert.equal(downloaded.events.find((event) => event.type === "terminal").outcome, "completed");
    assert.equal(downloaded.events.filter((event) => event.type === "chunk").length, 4);
    assert.equal(downloaded.events.find((event) => event.type === "evidence").sources[0].excerpt, "Fictional placeholder for a simulated interface demonstration. It provides no information about Fib Flowers.");
    await page.setViewportSize({ width: 211, height: 655 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("timeout, cancellation, connection errors, and no-match remain honest", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(deskUrl);
    const input = page.getByRole("textbox", { name: "Your message" });
    const outcome = page.getByLabel("Simulated outcome");
    const send = page.getByRole("button", { name: /^Send/ });
    await outcome.selectOption("timeout");
    await input.fill("Timeout test");
    await send.click();
    await page.locator(".request-status").getByText(/Simulated timeout: a 180-second limit/).waitFor({ timeout: 10000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 1);
    await page.locator("#history-panel summary").click();
    await page.getByRole("button", { name: "New conversation" }).click();
    await outcome.selectOption("complete");
    await input.fill("Cancellation test");
    await send.click();
    await page.locator(".entry.mock .entry-body").waitFor({ timeout: 8000 });
    await page.getByRole("button", { name: "Stop request" }).click();
    await page.locator(".request-status").getByText("Mock request cancelled. Any saved partial output remains visible.").waitFor();
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 1);
    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Cancellation test/ }).click();
    await page.locator(".request-status").getByText("Mock request cancelled. Any saved partial output remains visible.").waitFor();
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 1);
    await page.getByRole("button", { name: "New conversation" }).click();
    await outcome.selectOption("connection");
    await input.fill("Connection test");
    await send.click();
    await page.locator(".request-status").getByText("Simulated connection unavailable. No model was contacted.").waitFor({ timeout: 8000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 0);
    await page.getByRole("button", { name: "New conversation" }).click();
    await outcome.selectOption("no-match");
    await input.fill("No match test");
    await send.click();
    await page.locator(".request-status").getByText("No matching mock evidence retrieved. No response was generated.").waitFor({ timeout: 8000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 0);
    await page.getByRole("button", { name: "Inspect mock evidence" }).click();
    await page.getByRole("dialog").getByText("No matching mock evidence was included.").waitFor();
  } finally {
    await context.close();
    await browser.close();
  }
});

test("reloading during a request reports interruption without inventing an elapsed time", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(deskUrl);
    await page.getByRole("textbox", { name: "Your message" }).fill("Interrupted test");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator("#activity").getByText("Simulated vault retrieval in progress").waitFor();
    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Interrupted test/ }).click();
    await page.locator(".request-status").getByText(/Interrupted/).waitFor();
    await page.getByRole("button", { name: "Request details" }).click();
    await page.getByRole("dialog").getByText(/Elapsed: unavailable; no end time was recorded/).waitFor();
  } finally {
    await context.close();
    await browser.close();
  }
});

test("storage errors disable sending and the example does not overwrite drafts", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(deskUrl);
    await page.getByRole("textbox", { name: "Your message" }).fill("Keep this draft");
    await page.getByRole("button", { name: "Use Fib Flower example" }).click();
    await page.getByRole("alert").getByText(/already contains a draft/).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Your message" }).inputValue(), "Keep this draft");
    const failed = await context.newPage();
    await failed.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: { open() { throw new Error("test storage failure"); } } });
    });
    await failed.goto(deskUrl);
    await failed.getByRole("alert").getByText(/storage is unavailable/).waitFor();
    assert.ok(await failed.getByRole("button", { name: /^Send/ }).isDisabled());
  } finally {
    await context.close();
    await browser.close();
  }
});
