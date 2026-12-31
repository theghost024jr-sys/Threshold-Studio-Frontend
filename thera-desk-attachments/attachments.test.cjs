const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const deskUrl = pathToFileURL(path.join(__dirname, "index.html")).href;
const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";

test("selected, pasted, dropped, and mock-reference attachments persist and export exact bytes", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (!request.url().startsWith("file:") && !request.url().startsWith("blob:")) external.push(request.url()); });
  await page.addInitScript(() => {
    window.testClipboard = { writes: [], fail: false };
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => { if (window.testClipboard.fail) throw new Error("clipboard denied"); window.testClipboard.writes.push(text); } }
    });
  });
  try {
    await page.goto(deskUrl);
    await page.locator("#files").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Local notes\n", "utf8") });
    const pasteNotPrevented = await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
      return document.querySelector("#message").dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }));
    }, pngBase64);
    assert.ok(pasteNotPrevented);
    assert.ok(await page.locator("#draft-attachments img").evaluate((image) => image.complete && image.naturalWidth === 1));
    const plainPasteNotPrevented = await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.setData("text/plain", "ordinary pasted text");
      return document.querySelector("#message").dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }));
    });
    assert.ok(plainPasteNotPrevented);
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array([0, 255, 17, 128])], "dropped.bin", { type: "application/octet-stream" }));
      document.querySelector(".notebook").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await page.getByRole("button", { name: "Mock vault picker" }).click();
    await page.getByLabel("Filter fictional examples").fill("image");
    const picker = page.getByRole("dialog", { name: "Mock vault picker" });
    assert.equal(await picker.getByRole("button", { name: /Add mock document reference/ }).count(), 0);
    await picker.getByRole("button", { name: /Add mock image reference/ }).click();
    assert.equal(await page.locator("#draft-attachments .attachment-item").count(), 4);
    await page.getByRole("textbox", { name: "Your message" }).fill("Please examine these.");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/Mock response completed/).waitFor({ timeout: 10000 });
    assert.equal(await page.locator(".message-attachments .attachment-item").count(), 4);
    await page.getByRole("button", { name: "View local file pasted.png" }).click();
    const viewer = page.getByRole("dialog", { name: "pasted.png" });
    await viewer.getByText(/Backend: not connected. Model: not processed/).waitFor();
    await viewer.locator("img").waitFor();
    assert.ok(await viewer.locator("img").evaluate((image) => image.complete && image.naturalWidth === 1));
    const downloadingFile = page.waitForEvent("download");
    await viewer.getByRole("link", { name: "Download stored copy" }).click();
    const downloadedFile = await downloadingFile;
    assert.deepEqual(fs.readFileSync(await downloadedFile.path()), Buffer.from(pngBase64, "base64"));
    await page.getByRole("button", { name: "Close attachment" }).click();

    await page.getByRole("button", { name: "Copy displayed mock response" }).click();
    await page.getByText("Copied the displayed mock response.").waitFor();
    assert.match(await page.evaluate(() => window.testClipboard.writes[0]), /No attachment was sent or processed/);
    await page.evaluate(() => { window.testClipboard.fail = true; });
    await page.getByRole("button", { name: "Copy displayed mock response" }).click();
    await page.getByRole("alert").getByText(/Could not copy the displayed response/).waitFor();

    await page.reload();
    await page.locator("#history-panel summary").click();
    await page.getByRole("navigation", { name: "Previous conversations" }).getByRole("button", { name: /Please examine these/ }).click();
    assert.equal(await page.locator(".message-attachments .attachment-item").count(), 4);
    await page.getByRole("button", { name: "View local file notes.txt" }).click();
    await page.getByRole("dialog").getByText(/13 bytes|12 bytes/).waitFor();
    await page.getByRole("button", { name: "Close attachment" }).click();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history + files" }).click();
    const data = JSON.parse(fs.readFileSync(await (await downloading).path(), "utf8"));
    const question = data.events.find((event) => event.type === "question");
    assert.equal(question.text, "Please examine these.");
    assert.equal(question.attachments.length, 4);
    assert.equal(data.attachments.length, 3);
    const byName = (name) => {
      const reference = question.attachments.find((attachment) => attachment.name === name);
      return data.attachments.find((attachment) => attachment.id === reference.attachmentId);
    };
    assert.deepEqual(Buffer.from(byName("notes.txt").contentBase64, "base64"), Buffer.from("Local notes\n"));
    assert.deepEqual(Buffer.from(byName("pasted.png").contentBase64, "base64"), Buffer.from(pngBase64, "base64"));
    assert.deepEqual(Buffer.from(byName("dropped.bin").contentBase64, "base64"), Buffer.from([0, 255, 17, 128]));
    assert.equal(question.attachments.find((attachment) => attachment.name === "pasted.png").origin, "pasted");
    assert.equal(question.attachments.find((attachment) => attachment.name === "dropped.bin").origin, "dropped");
    assert.equal(question.attachments.find((attachment) => attachment.kind === "mock-vault-reference").path, "MOCK\\vault\\Example image.png");
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("attachment-only messages work and retry reuses stored file bytes", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  try {
    await page.goto(deskUrl);
    await page.locator("#files").setInputFiles({ name: "binary.dat", mimeType: "application/octet-stream", buffer: Buffer.from([4, 5, 6]) });
    await page.getByLabel("Simulated outcome").selectOption("timeout");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/Simulated timeout/).waitFor({ timeout: 10000 });
    await page.getByLabel("Simulated outcome").selectOption("complete");
    await page.getByRole("button", { name: "Retry with selected outcome" }).click();
    await page.locator(".request-status").getByText(/Mock response completed/).waitFor({ timeout: 10000 });
    assert.equal(await page.getByText("(Attachment-only message)").count(), 2);
    await page.locator("#history-panel summary").click();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export history + files" }).click();
    const data = JSON.parse(fs.readFileSync(await (await downloading).path(), "utf8"));
    const questions = data.events.filter((event) => event.type === "question");
    assert.equal(questions.length, 2);
    assert.equal(questions[0].text, "");
    assert.equal(questions[1].retryOf, questions[0].id);
    assert.equal(questions[0].attachments[0].attachmentId, questions[1].attachments[0].attachmentId);
    assert.equal(data.attachments.length, 1);
    assert.deepEqual(Buffer.from(data.attachments[0].contentBase64, "base64"), Buffer.from([4, 5, 6]));
    await page.locator("#files").setInputFiles({ name: "unsent.txt", mimeType: "text/plain", buffer: Buffer.from("draft") });
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByRole("alert").getByText(/draft or attachments/).waitFor();
    await page.getByRole("button", { name: "Remove unsent.txt" }).click();
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByText("A place for a conversation.").waitFor();
  } finally {
    await context.close();
    await browser.close();
  }
});

test("export failures are visible and never produce an incomplete success", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.addInitScript(() => {
      Blob.prototype.arrayBuffer = async function () { throw new Error("simulated export failure"); };
    });

    await page.goto(deskUrl);
    await page.locator("#files").setInputFiles({ name: "saved.txt", mimeType: "text/plain", buffer: Buffer.from("saved") });
    await page.getByLabel("Simulated outcome").selectOption("no-match");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/No matching mock evidence/).waitFor({ timeout: 8000 });
    await page.locator("#history-panel summary").click();
    let download = false;
    page.on("download", () => { download = true; });
    await page.getByRole("button", { name: "Export history + files" }).click();
    await page.getByRole("alert").getByText(/Could not export conversation history/).waitFor();
    assert.equal(download, false);
    assert.equal(await page.getByRole("button", { name: "View local file saved.txt" }).count(), 1);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("failed attachment storage preserves the unsent draft and creates no conversation", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      const originalAdd = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        if (this.name === "attachments") throw new DOMException("simulated storage failure", "QuotaExceededError");
        return originalAdd.apply(this, args);
      };
    });

    await page.goto(deskUrl);
    await page.locator("#files").setInputFiles({ name: "unsaved.txt", mimeType: "text/plain", buffer: Buffer.from("keep me") });
    await page.getByRole("textbox", { name: "Your message" }).fill("Keep this question");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.getByRole("alert").getByText(/simulated storage failure/).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Your message" }).inputValue(), "Keep this question");
    assert.equal(await page.getByRole("button", { name: "Remove unsaved.txt" }).count(), 1);
    await page.locator("#history-panel summary").click();
    await page.getByText("No saved conversations yet.").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("mismatched stored attachment bytes are not presented or exported as complete", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(deskUrl);
    await page.locator("#files").setInputFiles({ name: "original.txt", mimeType: "text/plain", buffer: Buffer.from("original") });
    await page.getByLabel("Simulated outcome").selectOption("no-match");
    await page.getByRole("button", { name: /^Send/ }).click();
    await page.locator(".request-status").getByText(/No matching mock evidence/).waitFor({ timeout: 8000 });
    await page.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.open("theras-desk-attachments-mock-v1", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("attachments", "readwrite");
        transaction.objectStore("attachments").put({ id: 1, blob: new Blob(["x"]) });
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onabort = () => reject(transaction.error);
      };
    }));
    await page.getByRole("button", { name: "View local file original.txt" }).click();
    await page.getByRole("alert").getByText(/does not match its saved metadata/).waitFor();
    await page.locator("#history-panel summary").click();
    let download = false;
    page.on("download", () => { download = true; });
    await page.getByRole("button", { name: "Export history + files" }).click();
    await page.getByRole("alert").getByText(/missing or does not match its saved size/).waitFor();
    assert.equal(download, false);
  } finally {
    await context.close();
    await browser.close();
  }
});
