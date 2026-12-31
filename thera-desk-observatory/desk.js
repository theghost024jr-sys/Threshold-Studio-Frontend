"use strict";

const $ = (selector) => document.querySelector(selector);
const ui = {
  history: $("#history-list"), newConversation: $("#new-conversation"), export: $("#export"),
  thread: $("#thread"), composer: $("#composer"), message: $("#message"), scenario: $("#scenario"),
  example: $("#example"), send: $("#send"), stop: $("#stop"), activity: $("#activity"),
  elapsed: $("#elapsed"), error: $("#error"), inspector: $("#inspector"),
  inspectorTitle: $("#inspector-title"), inspectorContent: $("#inspector-content"),
  closeInspector: $("#close-inspector")
};
const mockPath = "MOCK\\fib-flower-example.md";
const mockExcerpt = "Fictional placeholder for a simulated interface demonstration. It provides no information about Fib Flowers.";
const mockChunks = [
  "Simulation only: I cannot tell you what a Fib Flower is. ",
  "No model was contacted and no vault documents were searched.\n\n",
  "The example source is a fictional placeholder, not evidence about Fib Flowers. ",
  "A real answer would require an approved integration and material actually examined by Thera."
];
let db = null;
let currentId = null;
let active = null;
let busy = true;
let clock = null;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error || new Error("Storage transaction aborted."));
    transaction.onerror = () => {};
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("theras-desk-observatory-mock-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("conversations", { keyPath: "id", autoIncrement: true });
      const events = request.result.createObjectStore("events", { keyPath: "id", autoIncrement: true });
      events.createIndex("conversationId", "conversationId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Another tab is blocking the conversation store."));
  });
}

async function getAll(store, conversationId) {
  const transaction = db.transaction(store, "readonly");
  const done = transactionDone(transaction);
  const objectStore = transaction.objectStore(store);
  const request = conversationId === undefined
    ? objectStore.getAll()
    : objectStore.index("conversationId").getAll(conversationId);
  const result = await requestResult(request);
  await done;
  return result;
}

async function saveQuestion(text, scenario, startedAt) {
  const transaction = db.transaction(["conversations", "events"], "readwrite");
  const done = transactionDone(transaction);
  const conversations = transaction.objectStore("conversations");
  const events = transaction.objectStore("events");
  let conversationId = currentId;
  let question;
  const addQuestion = () => {
    question = events.add({
      conversationId, type: "question", timestamp: startedAt, text, scenario,
      simulatedModel: "qwen3:4b", context: "Current question only; no model request."
    });
  };
  if (conversationId === null) {
    const created = conversations.add({ title: text, timestamp: startedAt });
    created.onsuccess = () => { conversationId = created.result; addQuestion(); };
  } else {
    addQuestion();
  }
  await done;
  return { conversationId, requestId: question.result };
}

async function appendEvent(type, fields) {
  const transaction = db.transaction("events", "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore("events").add({
    conversationId: currentId, requestId: active.id, type,
    timestamp: new Date().toISOString(), ...fields
  });
  await done;
}

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function duration(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function showError(message, error) {
  ui.error.textContent = `${message}${error && error.message ? ` ${error.message}` : ""}`;
  ui.error.hidden = false;
}

function clearError() {
  ui.error.hidden = true;
  ui.error.textContent = "";
}

function setControls() {
  const unavailable = !db || busy || Boolean(active);
  ui.send.disabled = unavailable;
  ui.message.disabled = unavailable;
  ui.scenario.disabled = unavailable;
  ui.example.disabled = unavailable;
  ui.newConversation.disabled = unavailable;
  ui.export.disabled = unavailable;
  ui.history.querySelectorAll("button").forEach((button) => { button.disabled = unavailable; });
  ui.stop.hidden = !active;
  ui.stop.disabled = !active || active.id === null || active.cancelRequested;
  ui.stop.textContent = active && active.cancelRequested ? "Stopping…" : "Stop request";
  ui.elapsed.hidden = !active;
  ui.activity.textContent = active ? active.label : db ? "Ready · mock mode" : "Local history unavailable";
  if (active) ui.elapsed.textContent = duration(Date.now() - active.startMilliseconds);
}

function groupEvents(events) {
  const requests = [];
  const byId = new Map();
  events.forEach((event) => {
    if (event.type === "question") {
      const request = { question: event, stages: [], chunks: [], evidence: null, terminal: null };
      requests.push(request);
      byId.set(event.id, request);
      return;
    }
    const request = byId.get(event.requestId);
    if (!request) return;
    if (event.type === "stage") request.stages.push(event);
    if (event.type === "evidence") request.evidence = event;
    if (event.type === "chunk") request.chunks.push(event);
    if (event.type === "terminal") request.terminal = event;
  });
  return requests;
}

function requestStatus(request) {
  if (request.terminal) return request.terminal.message;
  if (active && active.id === request.question.id) return active.label;
  return "Interrupted: the page closed or the mock request could not finish. No completion was recorded.";
}

function addDetail(section, heading, lines) {
  const block = node("section", "detail-section");
  block.append(node("h3", "", heading));
  lines.forEach((line) => block.append(node("p", "", line)));
  section.append(block);
  return block;
}

function showInspector(request, evidenceOnly) {
  ui.inspectorTitle.textContent = evidenceOnly ? "Inspect mock evidence" : "Request details";
  ui.inspectorContent.replaceChildren();
  const isActive = active && active.id === request.question.id;
  const ended = request.terminal ? new Date(request.terminal.timestamp).getTime() : isActive ? Date.now() : null;
  const elapsed = ended === null ? "unavailable; no end time was recorded" : `${duration(ended - new Date(request.question.timestamp).getTime())} (browser-measured simulation time)`;
  if (!evidenceOnly) {
    addDetail(ui.inspectorContent, "REQUEST · SIMULATION ONLY", [
      "Snapshot when opened; reopen for the latest saved events.",
      `Request ID: mock-${request.question.id}`,
      `Started: ${formatTime(request.question.timestamp)}`,
      `Status: ${requestStatus(request)}`,
      `Simulated model label: ${request.question.simulatedModel}; no model was contacted.`,
      `Simulated outcome: ${request.question.scenario}.`,
      `Elapsed: ${elapsed}.`,
      `Submitted question: ${request.question.text}`
    ]);
    addDetail(ui.inspectorContent, "CONTEXT AND MODEL STATISTICS", [
      "Earlier messages sent to a model: none. This prototype makes no model request.",
      "The hypothetical simulated input is the submitted question and the mock excerpt, if shown. No system instructions were sent.",
      "Prompt/context token size, model loading time, prompt processing time, response generation time, and input/output tokens: unavailable; no model metrics were returned.",
      "Reasoning output: unavailable; no thinking transcript was returned."
    ]);
    const timeline = addDetail(ui.inspectorContent, "ACTIVITY · SIMULATED", []);
    const list = node("ul");
    request.stages.forEach((stage) => list.append(node("li", "", `${formatTime(stage.timestamp)} — ${stage.label}`)));
    if (request.terminal) list.append(node("li", "", `${formatTime(request.terminal.timestamp)} — ${request.terminal.message}`));
    if (!list.children.length) list.append(node("li", "", "No simulated activity recorded yet."));
    timeline.append(list);
  }
  const evidence = request.evidence;
  if (!evidence) {
    addDetail(ui.inspectorContent, "RETRIEVAL · SIMULATION ONLY", ["No simulated retrieval result is recorded for this request."]);
  } else {
    const block = addDetail(ui.inspectorContent, "RETRIEVAL · FICTIONAL, NOT THE VAULT", [
      `Simulated documents searched: ${evidence.searched}; matched: ${evidence.matched}; included in hypothetical input: ${evidence.sent}.`,
      `Simulated retrieval duration: ${duration(evidence.durationMs)} (browser-measured).`,
      "These counts and sources are demonstration data, not a vault inventory or authority ruling."
    ]);
    evidence.sources.forEach((source) => {
      block.append(node("p", "", `Fictional relative path: ${source.path}`));
      block.append(node("p", "", `Exact mock excerpt: ${source.excerpt.length} characters. No excerpt was sent to a model.`));
      block.append(node("pre", "", source.excerpt));
    });
    if (!evidence.sources.length) block.append(node("p", "", "No matching mock evidence was included."));
  }
  ui.inspector.showModal();
}

function makeButton(label, action) {
  const button = node("button", "link-button", label);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function makeMessage(request, expanded) {
  const fragment = document.createDocumentFragment();
  const question = node("article", "entry");
  const questionMeta = node("div", "entry-meta");
  questionMeta.append(node("strong", "", "James"), node("time", "", formatTime(request.question.timestamp)));
  question.append(questionMeta, node("p", "entry-body", request.question.text));
  fragment.append(question);

  const response = node("article", "entry mock");
  const meta = node("div", "entry-meta");
  meta.append(node("strong", "", "Sample response"), node("span", "status-tag", "MOCK · NOT THERA"));
  response.append(meta);
  const trace = node("details", "trace");
  trace.dataset.requestId = String(request.question.id);
  trace.open = expanded.has(String(request.question.id));
  trace.append(node("summary", "", "Processing details · simulation"));
  const traceContent = node("div", "trace-content");
  traceContent.append(
    node("p", "", `Status: ${requestStatus(request)}`),
    node("p", "", `Model label: ${request.question.simulatedModel} (simulated; not checked).`),
    node("p", "", "Reasoning output: unavailable. No model request or thinking transcript exists."),
    node("p", "", "Earlier messages sent to a model: none.")
  );
  trace.append(traceContent);
  response.append(trace);
  const answer = request.chunks.map((chunk) => chunk.text).join("");
  if (answer) response.append(node("p", "entry-body", answer));
  const status = node("p", "request-status", requestStatus(request));
  if (request.terminal && request.terminal.outcome !== "completed") status.classList.add("problem");
  response.append(status);
  const actions = node("div", "response-actions");
  if (request.evidence) actions.append(makeButton("Inspect mock evidence", () => showInspector(request, true)));
  actions.append(makeButton("Request details", () => showInspector(request, false)));
  response.append(actions);
  fragment.append(response);
  return fragment;
}

async function renderHistory() {
  const conversations = await getAll("conversations");
  ui.history.replaceChildren();
  if (!conversations.length) {
    ui.history.append(node("p", "", "No saved conversations yet."));
    return;
  }
  conversations.reverse().forEach((conversation) => {
    const button = node("button", "history-item");
    button.type = "button";
    if (conversation.id === currentId) button.setAttribute("aria-current", "true");
    button.append(node("span", "", conversation.title), node("small", "", formatTime(conversation.timestamp)));
    button.addEventListener("click", async () => {
      if (conversation.id !== currentId && ui.message.value) {
        showError("The composer contains a draft. Clear it manually before switching conversations.");
        return;
      }
      currentId = conversation.id;
      clearError();
      try { await render(); } catch (error) { showError("Could not load this conversation.", error); }
    });
    ui.history.append(button);
  });
}

async function renderThread() {
  const events = currentId === null ? [] : await getAll("events", currentId);
  const requests = groupEvents(events);
  const expanded = new Set([...ui.thread.querySelectorAll("details[open]")].map((item) => item.dataset.requestId));
  const nearBottom = ui.thread.getBoundingClientRect().bottom <= window.innerHeight + 80;
  ui.thread.replaceChildren();
  if (!requests.length) {
    const empty = node("div", "empty");
    empty.append(node("span", "", "✧"), node("p", "", "A place for a conversation."), node("small", "", "The demonstration is simulated, not Thera's words."));
    ui.thread.append(empty);
    return;
  }
  requests.forEach((request) => ui.thread.append(makeMessage(request, expanded)));
  if (active && nearBottom) ui.thread.lastElementChild.scrollIntoView({ block: "nearest" });
}

async function render() {
  await Promise.all([renderHistory(), renderThread()]);
  setControls();
}

async function recordStage(label) {
  await appendEvent("stage", { label });
  active.label = label;
  await render();
}

async function finish(outcome, message) {
  if (active.cancelRequested && outcome !== "cancelled") {
    outcome = "cancelled";
    message = "Mock request cancelled. Any saved partial output remains visible.";
  }
  await appendEvent("terminal", { outcome, message });
  active.label = message;
  await render();
}

function waitForStep(milliseconds) {
  return new Promise((resolve) => {
    if (active.cancelRequested) { resolve(); return; }
    const timeout = setTimeout(() => { active.wake = null; resolve(); }, milliseconds);
    active.wake = () => { clearTimeout(timeout); active.wake = null; resolve(); };
  });
}

async function cancelledAfter(milliseconds) {
  await waitForStep(milliseconds);
  if (!active.cancelRequested) return false;
  await finish("cancelled", "Mock request cancelled. Any saved partial output remains visible.");
  return true;
}

async function simulate(scenario) {
  await recordStage("Simulated vault retrieval in progress");
  const retrievalStart = Date.now();
  if (await cancelledAfter(900)) return;
  const noMatch = scenario === "no-match";
  await appendEvent("evidence", {
    searched: 3, matched: noMatch ? 0 : 1, sent: noMatch ? 0 : 1,
    durationMs: Date.now() - retrievalStart,
    sources: noMatch ? [] : [{ path: mockPath, excerpt: mockExcerpt }]
  });
  await recordStage(noMatch ? "Simulated retrieval: no matching evidence" : "Simulated retrieval complete · 1 fictional source");
  if (noMatch) {
    await finish("no-match", "No matching mock evidence retrieved. No response was generated.");
    return;
  }
  if (await cancelledAfter(350)) return;
  await recordStage("Simulated model loading");
  if (await cancelledAfter(900)) return;
  if (scenario === "connection") {
    await finish("connection", "Simulated connection unavailable. No model was contacted.");
    return;
  }
  await recordStage("Simulated response streaming");
  for (let index = 0; index < mockChunks.length; index += 1) {
    if (await cancelledAfter(500)) return;
    await appendEvent("chunk", { text: mockChunks[index] });
    await render();
    if (scenario === "timeout" && index === 1) {
      await finish("timeout", "Simulated timeout: a 180-second limit is illustrated in an accelerated demo. Partial mock output remains visible.");
      return;
    }
  }
  if (active.cancelRequested) {
    await finish("cancelled", "Mock request cancelled. Any saved partial output remains visible.");
    return;
  }
  await finish("completed", "Mock response completed. Model timings and token counts are unavailable.");
}

ui.composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = ui.message.value;
  if (!text.trim() || !db || busy || active) return;
  const scenario = ui.scenario.value;
  const startedAt = new Date().toISOString();
  active = { id: null, startMilliseconds: Date.now(), label: "Saving question · mock mode", cancelRequested: false, wake: null };
  clearError();
  setControls();
  clock = setInterval(setControls, 250);
  try {
    const saved = await saveQuestion(text, scenario, startedAt);
    currentId = saved.conversationId;
    active.id = saved.requestId;
    ui.message.value = "";
    await render();
    await simulate(scenario);
  } catch (error) {
    showError("The mock request could not be completed or saved. Previously saved events remain in history; any unsaved input remains in the composer.", error);
  } finally {
    clearInterval(clock);
    clock = null;
    active = null;
    try { if (db) await render(); } catch (error) { showError("Could not reload saved history.", error); }
    setControls();
  }
});

ui.message.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    ui.composer.requestSubmit();
  }
});
ui.example.addEventListener("click", () => {
  if (ui.message.value) {
    showError("The composer already contains a draft. Clear it manually before inserting the example.");
    return;
  }
  clearError();
  ui.message.value = "What is a Fib Flower?";
  ui.message.focus();
});
ui.stop.addEventListener("click", () => {
  if (!active || active.cancelRequested) return;
  active.cancelRequested = true;
  active.label = "Stopping simulated request";
  if (active.wake) active.wake();
  setControls();
});
ui.newConversation.addEventListener("click", async () => {
  if (currentId !== null && ui.message.value) {
    showError("The composer contains a draft. Clear it manually before switching conversations.");
    return;
  }
  currentId = null;
  clearError();
  try { await render(); ui.message.focus(); } catch (error) { showError("Could not open a new conversation.", error); }
});
ui.closeInspector.addEventListener("click", () => ui.inspector.close());
ui.export.addEventListener("click", async () => {
  busy = true;
  setControls();
  try {
    const [conversations, events] = await Promise.all([getAll("conversations"), getAll("events")]);
    const data = JSON.stringify({ format: "theras-desk-observatory-mock-v1", exportedAt: new Date().toISOString(), conversations, events }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = node("a");
    link.href = url;
    link.download = `theras-desk-mock-history-${new Date().toISOString().slice(0, 10)}.json`;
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
