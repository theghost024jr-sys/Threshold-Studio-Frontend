"use strict";

const $ = (selector) => document.querySelector(selector);
const ui = {
  history: $("#history-list"), newConversation: $("#new-conversation"), export: $("#export"),
  thread: $("#thread"), composer: $("#composer"), message: $("#message"), scenario: $("#scenario"),
  example: $("#example"), send: $("#send"), stop: $("#stop"), activity: $("#activity"),
  elapsed: $("#elapsed"), error: $("#error"), inspector: $("#inspector"),
  inspectorTitle: $("#inspector-title"), inspectorContent: $("#inspector-content"),
  closeInspector: $("#close-inspector"), tableEvidence: $("#table-evidence"),
  instruments: document.querySelectorAll("[data-instrument]")
};
const mockPath = "MOCK\\workshop-example.md";
const mockClaim = "Mock notebook is located in Mock workshop.";
const mockExcerpt = `Fictional interface example only. ${mockClaim} This says nothing about Fib Flowers.`;
const mockChunks = [
  "Simulation only: I cannot tell you what a Fib Flower is. ",
  "No model was contacted and no vault documents were searched.\n\n",
  "The example source contains a made-up relationship, not evidence about Fib Flowers. ",
  "A real answer would require an approved integration and material actually examined by Thera."
];
let db = null;
let currentId = null;
let active = null;
let busy = true;
let clock = null;
let viewRequests = [];
let inspectorMode = null;
let inspectorRequestId = null;
let inspectorFingerprint = null;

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
    const request = indexedDB.open("theras-desk-workshop-mock-v1", 1);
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

async function saveQuestion(text, scenario, startedAt, retryOf) {
  const transaction = db.transaction(["conversations", "events"], "readwrite");
  const done = transactionDone(transaction);
  const conversations = transaction.objectStore("conversations");
  const events = transaction.objectStore("events");
  let conversationId = currentId;
  let question;
  const addQuestion = () => {
    question = events.add({
      conversationId, type: "question", timestamp: startedAt, text, scenario,
      simulatedModel: "qwen3:4b", context: "Current question only; no model request.", retryOf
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
  active.saving = true;
  setControls();
  const transaction = db.transaction("events", "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore("events").add({
    conversationId: currentId, requestId: active.id, type,
    timestamp: new Date().toISOString(), ...fields
  });
  try { await done; } finally { active.saving = false; setControls(); }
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

function validRelationships(request) {
  if (!request || !request.evidence) return [];
  return (request.evidence.relationships || []).filter((relationship) =>
    relationship.claim === `${relationship.subject} ${relationship.predicate} ${relationship.object}.` &&
    request.evidence.sources.some((source) => source.path === relationship.sourcePath && source.excerpt.includes(relationship.claim))
  );
}

function setIndicator(name, state, description) {
  ui.instruments.forEach((button) => {
    if (button.dataset.instrument !== name) return;
    button.dataset.state = state;
    const label = `${button.dataset.label} — ${description}`;
    button.setAttribute("aria-label", label);
    button.title = label;
  });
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
  ui.thread.querySelectorAll("[data-retry]").forEach((button) => { button.disabled = unavailable; });
  ui.stop.hidden = !active;
  ui.stop.disabled = !active || active.id === null || active.cancelRequested || active.finalizing;
  ui.stop.textContent = active && active.cancelRequested ? "Stopping…" : active && active.finalizing ? "Finishing…" : "Stop request";
  ui.elapsed.hidden = !active;
  ui.activity.textContent = active ? active.label : db ? "Ready · mock mode" : "Local history unavailable";
  if (active) ui.elapsed.textContent = duration(Date.now() - active.startMilliseconds);
  const latest = viewRequests[viewRequests.length - 1];
  const failed = !active && ((!ui.error.hidden) || (latest && (!latest.terminal || latest.terminal.outcome !== "completed")));
  const processing = active && (active.phase === "processing" || active.phase === "streaming");
  const relationships = validRelationships(latest);
  const inspectingContext = ui.inspector.open && inspectorMode === "mug";
  setIndicator("pendant", processing ? "working" : failed ? "warning" : "idle", processing ? "simulated processing" : failed ? "simulated request ended without completion" : "idle");
  setIndicator("bracelet", active && active.phase === "retrieving" ? "working" : "idle", active && active.phase === "retrieving" ? "simulated retrieval" : "idle");
  setIndicator("mug", active && active.saving ? "working" : inspectingContext ? "available" : latest && latest.terminal ? "saved" : "idle", active && active.saving ? "saving local events" : inspectingContext ? "inspecting local context" : latest && latest.terminal ? "local mock outcome saved" : "idle");
  setIndicator("tree", relationships.length ? "available" : "idle", relationships.length ? `${relationships.length} fictional relationship available` : "no relationship recorded");
  ui.instruments.forEach((button) => {
    if (button.dataset.instrument === "tree" && button.classList.contains("hotspot")) button.textContent = relationships.length ? `✳ ${relationships.length}` : "✳";
    if (button.dataset.instrument === "tree" && button.querySelector("small")) button.querySelector("small").textContent = relationships.length ? `${relationships.length} mock` : "relationships";
    if (button.dataset.instrument === "mug" && button.querySelector("small")) button.querySelector("small").textContent = active && active.saving ? "saving" : inspectingContext ? "viewing" : latest && latest.terminal ? "saved locally" : "continuity";
  });
  ui.inspectorContent.querySelectorAll(".inspector-elapsed").forEach((element) => {
    if (active && String(active.id) === element.dataset.requestId) element.textContent = duration(Date.now() - active.startMilliseconds);
  });
  const inspectorStop = ui.inspectorContent.querySelector(".inspector-stop");
  if (inspectorStop) inspectorStop.disabled = !active || active.id === null || active.cancelRequested || active.finalizing;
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
  if (request.terminal) return `${request.terminal.message} Saved locally.`;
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

function inspectorRequest() {
  return inspectorRequestId === null
    ? viewRequests[viewRequests.length - 1]
    : viewRequests.find((request) => request.question.id === inspectorRequestId);
}

function elapsedDescription(request) {
  const isActive = active && active.id === request.question.id;
  const ended = request.terminal ? new Date(request.terminal.timestamp).getTime() : isActive ? Date.now() : null;
  return ended === null ? "unavailable; no end time was recorded" : `${duration(ended - new Date(request.question.timestamp).getTime())} (browser-measured simulation time)`;
}

function addEvidence(request) {
  const evidence = request && request.evidence;
  if (!evidence) {
    addDetail(ui.inspectorContent, "RETRIEVAL · SIMULATION ONLY", ["No simulated retrieval result is recorded for this request. Vault availability is not checked."]);
    return;
  }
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

function addContext(request) {
  const lastCompleted = [...viewRequests].reverse().find((item) => item.terminal && item.terminal.outcome === "completed");
  const block = addDetail(ui.inspectorContent, "CONVERSATION · LOCAL MOCK HISTORY", [
    `Conversation ID: ${currentId === null ? "none" : `mock-conversation-${currentId}`}.`,
    `Saved questions: ${viewRequests.length}; responses with saved mock output: ${viewRequests.filter((item) => item.chunks.length).length}.`,
    request ? `Local save: question and displayed events were confirmed in browser storage${request.terminal ? "; the terminal outcome was also saved" : "; no terminal outcome has been saved"}.` : "Local save: no conversation selected.",
    "Earlier messages supplied to a model: none. No model request was made; saved history is not model memory.",
    "Hypothetical simulated context: the current question and, when recorded, the fictional excerpt. Nothing was sent.",
    "Unresolved questions explicitly recorded: none. Questions in messages are not automatically promoted to recorded items.",
    `Last completed mock response: ${lastCompleted ? formatTime(lastCompleted.terminal.timestamp) : "none"}.`
  ]);
  viewRequests.forEach((item) => {
    const question = node("p", "saved-message", `James · ${formatTime(item.question.timestamp)}\n${item.question.text}`);
    block.append(question);
    if (item.chunks.length) block.append(node("p", "saved-message", `Sample response · MOCK\n${item.chunks.map((chunk) => chunk.text).join("")}`));
  });
}

function refreshInspector(force = false) {
  if (!ui.inspector.open && !force) return;
  const request = inspectorRequest();
  const fingerprint = JSON.stringify([inspectorMode, request && request.question.id, request && requestStatus(request), request && request.evidence, viewRequests.length, active && active.finalizing]);
  if (!force && fingerprint === inspectorFingerprint) return;
  inspectorFingerprint = fingerprint;
  const focusWasInContent = ui.inspectorContent.contains(document.activeElement);
  const focusedKey = focusWasInContent ? document.activeElement.dataset.focusKey : null;
  const scrollPosition = ui.inspector.scrollTop;
  ui.inspectorContent.replaceChildren();
  const titles = {
    pendant: "Pendant · processing", bracelet: "Bracelet · evidence", mug: "Mug · continuity",
    tree: "Blue tree · relationships", "model-monitor": "Model monitor",
    "evidence-monitor": "Evidence monitor", "conversation-monitor": "Conversation monitor",
    evidence: "Inspect mock evidence", details: "Request details"
  };
  ui.inspectorTitle.textContent = titles[inspectorMode];
  if (inspectorMode === "pendant") {
    const block = addDetail(ui.inspectorContent, "THINKING · SIMULATION ONLY", [
      request ? `Status: ${requestStatus(request)}` : "No request is active.",
      "Model label: qwen3:4b (simulated; no model was contacted).",
      "Reasoning output: unavailable. No thinking transcript was returned."
    ]);
    if (request) {
      const line = node("p", "", "Elapsed simulation time: ");
      const value = node("span", "inspector-elapsed", elapsedDescription(request));
      value.dataset.requestId = String(request.question.id);
      line.append(value);
      block.append(line);
    }
    const stop = node("button", "inspector-stop", "Stop request");
    stop.type = "button";
    stop.dataset.focusKey = "stop";
    stop.disabled = !active || active.id === null || active.cancelRequested || active.finalizing;
    stop.addEventListener("click", requestStop);
    block.append(stop);
  } else if (inspectorMode === "bracelet" || inspectorMode === "evidence" || inspectorMode === "evidence-monitor") {
    if (inspectorMode === "evidence-monitor") addDetail(ui.inspectorContent, "EVIDENCE MONITOR", [active && active.phase === "retrieving" ? "Simulated search in progress." : "No real vault search is running."]);
    addEvidence(request);
  } else if (inspectorMode === "mug" || inspectorMode === "conversation-monitor") {
    addContext(request);
  } else if (inspectorMode === "tree") {
    const relationships = validRelationships(request);
    const block = addDetail(ui.inspectorContent, "RELATIONSHIPS · FICTIONAL EXAMPLE ONLY", [
      "Material existing in the actual vault: unknown. Nothing was retrieved from the actual vault or supplied to a model.",
      request && request.evidence ? `Roots: ${request.evidence.matched} simulated retrieved match; ${request.evidence.sent} fictional excerpt in hypothetical input.` : "Roots: no simulated retrieval result is recorded for this request.",
      "Trunk: no context was supplied to a model. The current question and recorded mock excerpt are hypothetical context only.",
      `Branches: ${relationships.length} explicitly recorded and source-linked mock relationship(s).`,
      relationships.length ? `Leaves: fictional concepts ${[...new Set(relationships.flatMap((item) => [item.subject, item.object]))].join(", ")}.` : "Leaves: no fictional concepts recorded for this request.",
      "Incomplete branches: none explicitly recorded.",
      "Only explicitly recorded mock relationships linked to a fictional excerpt are shown. No vault-wide structure or authority is inferred."
    ]);
    relationships.forEach((relationship) => {
      block.append(node("p", "", `${relationship.claim} Source: ${relationship.sourcePath}`));
      block.append(makeButton("Inspect supporting mock source", () => openInspector("evidence", request.question.id)));
    });
    if (!relationships.length) block.append(node("p", "", "No supported mock relationship is recorded for this request."));
    if (request && request.evidence && (request.evidence.relationships || []).length !== relationships.length) {
      block.append(node("p", "", "A mock relationship could not be matched to its source excerpt and is not shown."));
    }
  } else if (inspectorMode === "model-monitor") {
    const block = addDetail(ui.inspectorContent, "MODEL MONITOR · NO LIVE CONNECTION", [
      "Ollama availability: not checked. Model label: qwen3:4b (simulated only).",
      request ? `Status: ${requestStatus(request)}` : "No request is active.",
      "CPU/GPU execution, context usage, input/output tokens, response speed, model load, prompt evaluation and generation durations: unavailable; no model metrics were returned."
    ]);
    if (request) {
      const line = node("p", "", "Elapsed simulation time: ");
      const value = node("span", "inspector-elapsed", elapsedDescription(request));
      value.dataset.requestId = String(request.question.id);
      line.append(value);
      block.append(line);
    } else block.append(node("p", "", "Elapsed: unavailable."));
  } else if (inspectorMode === "details" && request) {
    addDetail(ui.inspectorContent, "REQUEST · SIMULATION ONLY", [
      `Request ID: mock-${request.question.id}`,
      `Started: ${formatTime(request.question.timestamp)}`,
      `Status: ${requestStatus(request)}`,
      `Simulated model label: ${request.question.simulatedModel}; no model was contacted.`,
      `Simulated outcome: ${request.question.scenario}.`,
      `Elapsed: ${elapsedDescription(request)}.`,
      `Submitted question: ${request.question.text}`,
      request.question.retryOf ? `Retry of: mock-${request.question.retryOf}.` : "Original request; not a retry."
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
    addEvidence(request);
  } else {
    addDetail(ui.inspectorContent, "SIMULATION ONLY", ["No request is selected."]);
  }
  ui.inspector.scrollTop = scrollPosition;
  if (focusWasInContent) {
    const replacement = [...ui.inspectorContent.querySelectorAll("[data-focus-key]")].find((item) => item.dataset.focusKey === focusedKey);
    if (replacement && !replacement.disabled) replacement.focus();
    else ui.closeInspector.focus();
  }
}

function openInspector(mode, requestId = null) {
  inspectorMode = mode;
  inspectorRequestId = requestId;
  inspectorFingerprint = null;
  refreshInspector(true);
  if (!ui.inspector.open) ui.inspector.showModal();
  setControls();
}

function showInspector(request, evidenceOnly) {
  openInspector(evidenceOnly ? "evidence" : "details", request.question.id);
}

function makeButton(label, action) {
  const button = node("button", "link-button", label);
  button.type = "button";
  button.dataset.focusKey = label;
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
  if ((!request.terminal || request.terminal.outcome !== "completed") && !(active && active.id === request.question.id)) {
    const retry = makeButton("Retry with selected outcome", () => {
      if (ui.message.value) {
        showError("The composer contains a draft. Clear it manually before retrying.");
        return;
      }
      void startRequest(request.question.text, ui.scenario.value, request.question.id, false);
    });
    retry.dataset.retry = "true";
    actions.append(retry);
  }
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
  viewRequests = requests;
  renderTableEvidence();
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
  refreshInspector();
}

function renderTableEvidence() {
  const request = viewRequests[viewRequests.length - 1];
  ui.tableEvidence.replaceChildren(node("strong", "", "TABLETOP · MOCK EVIDENCE"));
  if (!request || !request.evidence) {
    ui.tableEvidence.append(node("p", "", "No simulated sources recorded for this request."));
    return;
  }
  if (!request.evidence.sources.length) {
    ui.tableEvidence.append(node("p", "", "No matching mock evidence."));
    return;
  }
  request.evidence.sources.forEach((source, index) => {
    const button = node("button", "", `✧ Mock source ${String(index + 1).padStart(2, "0")} · ${source.path}`);
    button.type = "button";
    button.addEventListener("click", () => showInspector(request, true));
    ui.tableEvidence.append(button);
  });
}

async function recordStage(label, phase) {
  await appendEvent("stage", { label });
  active.label = label;
  active.phase = phase;
  await render();
}

async function finish(outcome, message) {
  if (active.cancelRequested && outcome !== "cancelled") {
    outcome = "cancelled";
    message = "Mock request cancelled. Any saved partial output remains visible.";
  }
  active.finalizing = true;
  await recordStage("Persisting simulated request outcome", "persisting");
  await appendEvent("terminal", { outcome, message });
  active.label = `${message} Saved locally.`;
  active.phase = "saved";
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
  await recordStage("Retrieving · simulated vault search", "retrieving");
  const retrievalStart = Date.now();
  if (await cancelledAfter(900)) return;
  const noMatch = scenario === "no-match";
  await appendEvent("evidence", {
    searched: 3, matched: noMatch ? 0 : 1, sent: noMatch ? 0 : 1,
    durationMs: Date.now() - retrievalStart,
    sources: noMatch ? [] : [{ path: mockPath, excerpt: mockExcerpt }],
    relationships: noMatch ? [] : [{ subject: "Mock notebook", predicate: "is located in", object: "Mock workshop", claim: mockClaim, sourcePath: mockPath }]
  });
  await recordStage(noMatch ? "Simulated retrieval: no matching evidence" : "Preparing · assembling fictional context", "preparing");
  if (noMatch) {
    await finish("no-match", "No matching mock evidence retrieved. No response was generated.");
    return;
  }
  if (await cancelledAfter(350)) return;
  await recordStage("Processing · simulated model activity", "processing");
  if (await cancelledAfter(900)) return;
  if (scenario === "connection") {
    await finish("connection", "Simulated connection unavailable. No model was contacted.");
    return;
  }
  await recordStage("Streaming · simulated response", "streaming");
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

async function startRequest(text, scenario, retryOf, clearComposer) {
  if (!text.trim() || !db || busy || active) return;
  const startedAt = new Date().toISOString();
  active = { id: null, startMilliseconds: Date.now(), label: "Submitted · saving question", phase: "submitted", saving: true, finalizing: false, cancelRequested: false, wake: null };
  clearError();
  setControls();
  clock = setInterval(setControls, 250);
  try {
    const saved = await saveQuestion(text, scenario, startedAt, retryOf);
    active.saving = false;
    currentId = saved.conversationId;
    active.id = saved.requestId;
    if (clearComposer) ui.message.value = "";
    await render();
    await simulate(scenario);
  } catch (error) {
    showError("The mock request encountered an error. Previously saved events remain in history; inspect the request before retrying. Any unsaved input remains in the composer.", error);
  } finally {
    clearInterval(clock);
    clock = null;
    active = null;
    try { if (db) await render(); } catch (error) { showError("Could not reload saved history.", error); }
    setControls();
  }
}

ui.composer.addEventListener("submit", (event) => {
  event.preventDefault();
  void startRequest(ui.message.value, ui.scenario.value, null, true);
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
function requestStop() {
  if (!active || active.cancelRequested || active.finalizing) return;
  active.cancelRequested = true;
  active.label = "Stopping simulated request";
  if (active.wake) active.wake();
  setControls();
}
ui.stop.addEventListener("click", requestStop);
ui.instruments.forEach((button) => {
  button.addEventListener("click", () => openInspector(button.dataset.instrument));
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
ui.inspector.addEventListener("close", () => {
  inspectorMode = null;
  inspectorRequestId = null;
  inspectorFingerprint = null;
  setControls();
});
ui.export.addEventListener("click", async () => {
  busy = true;
  setControls();
  try {
    const [conversations, events] = await Promise.all([getAll("conversations"), getAll("events")]);
    const data = JSON.stringify({ format: "theras-desk-workshop-mock-v1", exportedAt: new Date().toISOString(), conversations, events }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = node("a");
    link.href = url;
    link.download = `theras-desk-workshop-mock-history-${new Date().toISOString().slice(0, 10)}.json`;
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
