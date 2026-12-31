const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const deskUrl = pathToFileURL(path.join(__dirname, "index.html")).href;

test("workshop instruments reflect saved mock events and expose their sources", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!request.url().startsWith("file:")) external.push(request.url()); });
  try {
    await page.goto(deskUrl);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const toolbar = page.getByRole("navigation", { name: "Workshop instruments and monitors" });
    const dialog = page.getByRole("dialog");
    const close = page.getByRole("button", { name: "Close details" });
    await toolbar.getByRole("button", { name: /Blue tree: mock relationships/ }).focus();
    await page.keyboard.press("Enter");
    await dialog.getByText("No supported mock relationship is recorded for this request.").waitFor();
    await page.keyboard.press("Escape");
    assert.ok(await toolbar.getByRole("button", { name: /Blue tree: mock relationships/ }).evaluate((element) => element === document.activeElement));

    await page.getByRole("button", { name: "Use Fib Flower example" }).click();
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator("#activity").getByText("Retrieving · simulated vault search").waitFor();
    assert.equal(await toolbar.locator('[data-instrument="bracelet"]').getAttribute("data-state"), "working");
    await toolbar.getByRole("button", { name: /Bracelet: evidence/ }).click();
    await dialog.getByText(/No simulated retrieval result is recorded/).waitFor();
    await close.click();
    await page.locator("#elapsed").getByText("00:01").waitFor();
    const source = page.getByRole("button", { name: /Mock source 01/ });
    await source.waitFor();
    await source.click();
    await dialog.getByText(/MOCK\\workshop-example\.md/).waitFor();
    await dialog.getByText(/Mock notebook is located in Mock workshop/).waitFor();
    await close.click();
    await page.locator("#activity").getByText("Processing · simulated model activity").waitFor();
    assert.equal(await toolbar.locator('[data-instrument="pendant"]').getAttribute("data-state"), "working");
    await toolbar.getByRole("button", { name: /Pendant: processing/ }).click();
    await dialog.getByText(/Reasoning output: unavailable/).waitFor();
    assert.ok(await dialog.getByRole("button", { name: "Stop request" }).isEnabled());
    await close.click();
    await page.locator(".request-status").getByText(/Mock response completed/).waitFor({ timeout: 10000 });
    assert.equal(await toolbar.locator('[data-instrument="tree"]').getAttribute("data-state"), "available");
    await page.locator(".hotspot.tree").click();
    await dialog.getByText(/Mock notebook is located in Mock workshop/).waitFor();
    await dialog.getByRole("button", { name: "Inspect supporting mock source" }).click();
    await dialog.getByText(/Fictional relative path/).waitFor();
    await close.click();
    await toolbar.getByRole("button", { name: /Mug: conversation context/ }).click();
    await dialog.getByText(/Earlier messages supplied to a model: none/).waitFor();
    await dialog.getByText(/terminal outcome was also saved/).waitFor();
    await dialog.getByText(/What is a Fib Flower/).waitFor();
    await close.click();
    for (const [instrument, text] of [
      ["model-monitor", /CPU\/GPU execution/],
      ["evidence-monitor", /Simulated documents searched: 3/],
      ["conversation-monitor", /Conversation ID: mock-conversation-/]
    ]) {
      await toolbar.locator(`[data-instrument="${instrument}"]`).click();
      await dialog.getByText(text).waitFor();
      await close.click();
    }

    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /What is a Fib Flower/ }).click();
    await page.getByText(/Simulation only: I cannot tell you what a Fib Flower is/).waitFor();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history + files" }).click();
    const data = JSON.parse(fs.readFileSync(await (await downloading).path(), "utf8"));
    const evidence = data.events.find((event) => event.type === "evidence");
    assert.equal(evidence.sources[0].path, "MOCK\\workshop-example.md");
    assert.ok(evidence.sources[0].excerpt.includes(evidence.relationships[0].claim));
    assert.equal(data.events.find((event) => event.type === "terminal").outcome, "completed");
    assert.deepEqual(data.events.filter((event) => event.type === "stage").map((event) => event.label), [
      "Retrieving · simulated vault search", "Preparing · assembling fictional context",
      "Processing · simulated model activity", "Streaming · simulated response", "Persisting simulated request outcome"
    ]);
    await page.setViewportSize({ width: 211, height: 655 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("timeout and cancellation retain partial text; retry appends a new request", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  try {
    await page.goto(deskUrl);
    await page.getByLabel("Simulated outcome").selectOption("timeout");
    await page.getByRole("textbox", { name: "Your message" }).fill("Retry this question");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/Simulated timeout/).waitFor({ timeout: 10000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 1);
    await page.getByLabel("Simulated outcome").selectOption("complete");
    await page.getByRole("button", { name: "Retry with selected outcome" }).click();
    await page.locator(".request-status").getByText(/Mock response completed/).waitFor({ timeout: 10000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 2);
    await page.locator("#history-panel summary").click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history + files" }).click();
    const data = JSON.parse(fs.readFileSync(await (await download).path(), "utf8"));
    const questions = data.events.filter((event) => event.type === "question");
    assert.equal(questions.length, 2);
    assert.equal(questions[1].retryOf, questions[0].id);
    assert.deepEqual(data.events.filter((event) => event.type === "terminal").map((event) => event.outcome), ["timeout", "completed"]);
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByRole("textbox", { name: "Your message" }).fill("Cancel this question");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".entry.mock .entry-body").waitFor({ timeout: 8000 });
    await page.getByRole("navigation", { name: "Workshop instruments and monitors" }).getByRole("button", { name: /Pendant: processing/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Stop request" }).click();
    await page.getByRole("button", { name: "Close details" }).click();
    await page.locator(".request-status").getByText(/Mock request cancelled/).waitFor();
    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Cancel this question/ }).click();
    await page.locator(".request-status").getByText(/Mock request cancelled/).waitFor();
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 1);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("connection errors, no-match, interruption, and storage failure do not claim success", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(deskUrl);
    await page.getByLabel("Simulated outcome").selectOption("connection");
    await page.getByRole("textbox", { name: "Your message" }).fill("Connection test");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/Simulated connection unavailable/).waitFor({ timeout: 8000 });
    assert.equal(await page.locator(".entry.mock .entry-body").count(), 0);
    await page.locator("#history-panel summary").click();
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByLabel("Simulated outcome").selectOption("no-match");
    await page.getByRole("textbox", { name: "Your message" }).fill("No match test");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/No matching mock evidence/).waitFor({ timeout: 8000 });
    assert.equal(await page.getByRole("button", { name: /Mock source 01/ }).count(), 0);
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByLabel("Simulated outcome").selectOption("complete");
    await page.getByRole("textbox", { name: "Your message" }).fill("Interrupted test");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator("#activity").getByText(/Retrieving/).waitFor();
    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Interrupted test/ }).click();
    await page.locator(".request-status").getByText(/Interrupted/).waitFor();
    await page.getByRole("button", { name: "Request details" }).click();
    await page.getByRole("dialog").getByText(/Elapsed: unavailable; no end time was recorded/).waitFor();
    const failed = await context.newPage();
    await failed.addInitScript(() => { Object.defineProperty(window, "indexedDB", { value: { open() { throw new Error("storage failure"); } } }); });
    await failed.goto(deskUrl);
    await failed.getByRole("alert").getByText(/storage is unavailable/).waitFor();
    assert.ok(await failed.getByRole("button", { name: /^Send/ }).isDisabled());
  } finally {
    await context.close();
    await browser.close();
  }
});

test("long original messages remain intact and readable after reopening", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const text = `  Long conversation example\n${"A".repeat(2200)}\n\n${"Another line of the original message. ".repeat(80)}  `;
  try {
    await page.goto(deskUrl);
    await page.getByLabel("Simulated outcome").selectOption("no-match");
    await page.getByRole("textbox", { name: "Your message" }).fill(text);
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/No matching mock evidence/).waitFor({ timeout: 8000 });
    assert.equal(await page.locator(".entry:not(.mock) .entry-body").textContent(), text);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Long conversation example/ }).click();
    assert.equal(await page.locator(".entry:not(.mock) .entry-body").textContent(), text);
  } finally {
    await context.close();
    await browser.close();
  }
});
