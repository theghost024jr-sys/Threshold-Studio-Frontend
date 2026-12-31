"use strict";

const $ = (selector) => document.querySelector(selector);
const elements = {
  history: $("#history"), count: $("#conversation-count"), thread: $("#thread"),
  composer: $("#composer"), message: $("#message"), send: $("#send"), stop: $("#stop"),
  newConversation: $("#new-conversation"), export: $("#export"), error: $("#error"),
  activity: $("#activity"), activityText: $("#activity-text"), source: $("#source")
};
let db;
let currentId = null;
let processing = false;
let busy = true;
let timer = null;

const sampleReply = "This is a fixed example response, not a message from Thera. No vault search or model request was made. Once an integration is reviewed and approved, this space can show an actual response and its associated evidence.";
const samplePath = "EXAMPLE ONLY\\fictional-notebook.md";

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error || new Error("The storage transaction was aborted."));
    transaction.onerror = () => {};
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("theras-desk-mock-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("conversations", { keyPath: "id", autoIncrement: true });
      const messages = request.result.createObjectStore("messages", { keyPath: "id", autoIncrement: true });
      messages.createIndex("conversationId", "conversationId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Another browser tab is blocking the conversation store."));
  });
}

function setControls() {
  const unavailable = !db || busy || processing;
  elements.send.disabled = unavailable;
  elements.message.disabled = !db || busy || processing;
  elements.newConversation.disabled = unavailable;
  elements.export.disabled = !db || busy || processing;
  elements.stop.hidden = !processing;
  elements.stop.disabled = busy;
  elements.history.querySelectorAll("button").forEach((button) => { button.disabled = unavailable; });
  elements.activity.classList.toggle("processing", processing);
  elements.activityText.textContent = processing ? "Preparing a mock reply…" : db ? "Ready in mock mode" : "Local history unavailable";
}

function showError(message, error) {
  elements.error.textContent = `${message}${error && error.message ? ` ${error.message}` : ""}`;
  elements.error.hidden = false;
}

function clearError() {
  elements.error.hidden = true;
  elements.error.textContent = "";
}

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

async function getAll(store) {
  const transaction = db.transaction(store, "readonly");
  const done = transactionDone(transaction);
  const result = await requestResult(transaction.objectStore(store).getAll());
  await done;
  return result;
}

async function saveMessage(role, text, conversationId) {
  const transaction = db.transaction("messages", "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore("messages").add({ conversationId, role, text, timestamp: new Date().toISOString() });
  await done;
}

async function saveFirstMessage(text) {
  const transaction = db.transaction(["conversations", "messages"], "readwrite");
  const done = transactionDone(transaction);
  const timestamp = new Date().toISOString();
  const request = transaction.objectStore("conversations").add({ title: text, timestamp });
  request.onsuccess = () => transaction.objectStore("messages").add({ conversationId: request.result, role: "james", text, timestamp });
  await done;
  return request.result;
}

function setSource(showExample) {
  elements.source.replaceChildren();
  const icon = document.createElement("span");
  icon.className = "source-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "▤";
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = showExample ? "Fictional example — not retrieved" : "No vault documents retrieved";
  const explanation = document.createElement("p");
  explanation.textContent = showExample
    ? "Illustrative path only. This file is not claimed to exist in the vault."
    : "Send a mock message to see how a fictional source reference would appear.";
  details.append(title);
  if (showExample) {
    const path = document.createElement("code");
    path.textContent = samplePath;
    details.append(path);
  }
  details.append(explanation);
  elements.source.append(icon, details);
}

async function renderHistory() {
  const conversations = await getAll("conversations");
  elements.count.textContent = String(conversations.length).padStart(2, "0");
  elements.history.replaceChildren();
  if (!conversations.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "Your conversations will find a home here.";
    elements.history.append(empty);
    return;
  }
  conversations.reverse().forEach((conversation) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    if (conversation.id === currentId) button.setAttribute("aria-current", "true");
    const title = document.createElement("strong");
    title.textContent = conversation.title;
    const date = document.createElement("span");
    date.textContent = formatTime(conversation.timestamp);
    button.append(title, date);
    button.addEventListener("click", async () => {
      currentId = conversation.id;
      clearError();
      try { await render(); } catch (error) { showError("Could not load this conversation.", error); }
    });
    elements.history.append(button);
  });
}

async function renderThread() {
  const transaction = db.transaction("messages", "readonly");
  const done = transactionDone(transaction);
  const messages = currentId === null ? [] : await requestResult(transaction.objectStore("messages").index("conversationId").getAll(currentId));
  await done;
  elements.thread.replaceChildren();
  setSource(messages.some((message) => message.role === "mock"));
  if (!messages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-thread";
    const symbol = document.createElement("span");
    symbol.className = "empty-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = "✧";
    const title = document.createElement("p");
    title.textContent = "A conversation starts with a thought.";
    const caption = document.createElement("span");
    caption.textContent = "This prototype uses a clearly labeled sample reply.";
    empty.append(symbol, title, caption);
    elements.thread.append(empty);
    return;
  }
  messages.forEach((message) => {
    const article = document.createElement("article");
    article.className = `message ${message.role}`;
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = message.role === "james" ? "J" : message.role === "mock" ? "t." : "—";
    const content = document.createElement("div");
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const name = document.createElement("strong");
    name.textContent = message.role === "james" ? "James" : message.role === "mock" ? "Sample response" : "Desk";
    const time = document.createElement("time");
    time.dateTime = message.timestamp;
    time.textContent = formatTime(message.timestamp);
    meta.append(name, time);
    if (message.role === "mock") {
      const label = document.createElement("span");
      label.className = "mock-label";
      label.textContent = "MOCK · NOT THERA";
      meta.append(label);
    }
    const body = document.createElement("p");
    body.className = "message-body";
    body.textContent = message.text;
    content.append(meta, body);
    if (message.role === "mock") {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "source-link";
      link.textContent = "View fictional source example ↗";
      link.addEventListener("click", () => { setSource(true); elements.source.scrollIntoView({ block: "nearest" }); });
      content.append(link);
    }
    article.append(avatar, content);
    elements.thread.append(article);
  });
  elements.thread.scrollTop = elements.thread.scrollHeight;
}

async function render() {
  await Promise.all([renderHistory(), renderThread()]);
  setControls();
}

async function finishMock(stopped) {
  if (!processing || busy) return;
  clearTimeout(timer);
  busy = true;
  setControls();
  let saved = false;
  try {
    await saveMessage(stopped ? "system" : "mock", stopped ? "Mock request stopped. No response was generated." : sampleReply, currentId);
    saved = true;
    processing = false;
    await render();
  } catch (error) {
    processing = false;
    showError(saved
      ? "The mock request outcome was saved, but the conversation could not be refreshed. Reload to view it."
      : "Could not save the mock request outcome. Your saved message remains in history; no outcome was recorded.", error);
  } finally {
    busy = false;
    setControls();
  }
}

elements.composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = elements.message.value;
  if (!text.trim() || busy || processing || !db) return;
  busy = true;
  clearError();
  setControls();
  try {
    if (currentId === null) currentId = await saveFirstMessage(text);
    else await saveMessage("james", text, currentId);
    elements.message.value = "";
    processing = true;
    await render();
    timer = setTimeout(() => { void finishMock(false); }, 1800);
  } catch (error) {
    processing = false;
    showError("Could not complete the request. If your message was saved, it remains in history; otherwise it is still in the input.", error);
  } finally {
    busy = false;
    setControls();
  }
});

elements.message.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    elements.composer.requestSubmit();
  }
});

elements.stop.addEventListener("click", () => { void finishMock(true); });
elements.newConversation.addEventListener("click", async () => {
  currentId = null;
  clearError();
  try { await render(); elements.message.focus(); } catch (error) { showError("Could not open a new conversation.", error); }
});

elements.export.addEventListener("click", async () => {
  busy = true;
  setControls();
  try {
    const [conversations, messages] = await Promise.all([getAll("conversations"), getAll("messages")]);
    const data = JSON.stringify({ format: "theras-desk-mock-v1", exportedAt: new Date().toISOString(), conversations, messages }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `theras-desk-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    showError("Could not export conversation history.", error);
  } finally {
    busy = false;
    setControls();
  }
});

setControls();
openDatabase().then(async (database) => {
  db = database;
  db.onversionchange = () => {
    db.close();
    db = null;
    showError("Local history was closed because another tab changed it. Reload this page.");
    setControls();
  };
  await render();
}).catch((error) => {
  if (db) db.close();
  db = null;
  showError("Local conversation storage is unavailable. Sending is disabled so messages are not lost.", error);
}).finally(() => {
  busy = false;
  setControls();
});
