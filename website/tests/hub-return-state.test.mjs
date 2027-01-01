import assert from "node:assert/strict";
import test from "node:test";

const scriptUrl = new URL("../scripts/hub-return-state.js", import.meta.url);
let moduleSequence = 0;

async function loadReturnHub({ state, fetch }) {
  const reading = { textContent: "initial reading" };
  const field = {
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    }
  };
  const continuation = {
    href: "/portal/motion",
    textContent: "Enter the Motion Field",
    hidden: true,
    removeAttribute(name) {
      if (name === "href") delete this.href;
    }
  };
  const originalDescriptors = new Map(
    ["document", "sessionStorage", "fetch", "console"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key)
    ])
  );
  const elements = new Map([
    ["[data-hub-return-reading]", reading],
    ["[data-hub-return-continuation]", continuation],
    ["[data-return-field]", field]
  ]);
  const replaceGlobal = (key, value) => Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value
  });

  replaceGlobal("document", { querySelector: (selector) => elements.get(selector) || null });
  replaceGlobal("sessionStorage", {
    getItem(key) {
      assert.equal(key, "threshold-return-state");
      return state ? JSON.stringify(state) : null;
    },
    setItem(key, value) {
      assert.equal(key, "threshold-return-state");
      state = JSON.parse(value);
    }
  });
  replaceGlobal("fetch", fetch);
  replaceGlobal("console", { warn() {}, error() {} });

  try {
    const moduleUrl = new URL(scriptUrl);
    moduleUrl.searchParams.set("test", String(++moduleSequence));
    const module = await import(moduleUrl.href);
    await module.returnHubReady;
  } finally {
    for (const [key, descriptor] of originalDescriptors) {
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        delete globalThis[key];
      }
    }
  }

  return { reading, continuation, field };
}

function confirmedReceipt(submissionId) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      state: {
        submissionId,
        status: "awaiting_validation",
        updatedAt: "2026-12-15T00:00:00.000Z"
      }
    })
  };
}

test("reveals only D1-confirmed evidence and fails closed for unknown origins", async () => {
  const submissionId = "11111111-1111-4111-8111-111111111111";
  const known = await loadReturnHub({
    state: { origin: "Shore", value: "quiet", detail: "A shoreline signal.", submissionId },
    fetch: async (url, options) => {
      assert.equal(url, "/api/return-hub/commit");
      assert.equal(options.method, "POST");
      assert.deepEqual(JSON.parse(options.body), { submissionId });
      return confirmedReceipt(submissionId);
    }
  });
  assert.match(known.reading.textContent, /recorded for this session/);
  assert.match(known.reading.textContent, /signal details remain unvalidated/);
  assert.equal(known.continuation.href, "/portal/ocean");
  assert.match(known.continuation.textContent, /Suggested passage/);
  assert.equal(known.continuation.hidden, false);
  assert.equal(known.field.attributes["data-receipt-confirmed"], "true");

  const unknown = await loadReturnHub({
    state: {
      origin: "Unregistered Place",
      value: "signal",
      detail: "No registered seam.",
      submissionId
    },
    fetch: async () => confirmedReceipt(submissionId)
  });
  assert.match(unknown.reading.textContent, /recorded for this session/);
  assert.equal(unknown.continuation.hidden, true);
  assert.equal("href" in unknown.continuation, false);
});

test("does not reveal a pending session signal when D1 confirmation fails", async () => {
  const submissionId = "22222222-2222-4222-8222-222222222222";
  const result = await loadReturnHub({
    state: { origin: "Shore", value: "quiet", detail: "A shoreline signal.", submissionId },
    fetch: async () => ({ ok: false, status: 503 })
  });

  assert.match(result.reading.textContent, /D1 confirmation failed/);
  assert.equal(result.continuation.hidden, true);
  assert.equal("href" in result.continuation, false);
  assert.equal(result.field.attributes["data-receipt-confirmed"], undefined);
});

test("restores only a server-confirmed receipt when session detail is absent", async () => {
  const submissionId = "33333333-3333-4333-8333-333333333333";
  const result = await loadReturnHub({
    state: null,
    fetch: async (url, options) => {
      assert.equal(url, "/api/return-hub/state");
      assert.equal(options.method, undefined);
      return confirmedReceipt(submissionId);
    }
  });

  assert.match(result.reading.textContent, /receipt is recorded for this session/);
  assert.match(result.reading.textContent, /detail is unavailable/);
  assert.equal(result.continuation.hidden, true);
  assert.equal(result.field.attributes["data-receipt-confirmed"], "true");
});

test("reports the server as unavailable instead of treating absent D1 as empty state", async () => {
  const result = await loadReturnHub({
    state: null,
    fetch: async () => ({ ok: false, status: 503 })
  });

  assert.match(result.reading.textContent, /could not be confirmed/);
  assert.equal(result.continuation.hidden, true);
  assert.equal(result.field.attributes["data-receipt-confirmed"], undefined);
});

test("does not show a field trace when the server has no receipt", async () => {
  const result = await loadReturnHub({
    state: null,
    fetch: async () => ({ ok: true, json: async () => ({ state: null }) })
  });

  assert.match(result.reading.textContent, /No return evidence is recorded/);
  assert.equal(result.field.attributes["data-receipt-confirmed"], undefined);
});

test("receipts a bridged Seed return without validating or routing its content", async () => {
  const submissionId = "44444444-4444-4444-8444-444444444444";
  const result = await loadReturnHub({
    state: {
      origin: "Seed Return",
      value: "dialogue",
      detail: "A Seed reached the Hub with its acquisition and return lineage intact.",
      submissionId,
      engineTransitionId: "transition:8:input:8:dialogue:0",
      engineSourceEventIds: ["input:8:dialogue:0"]
    },
    fetch: async (url, options) => {
      if (url.startsWith("/api/engine/state/dialogue?")) {
        return {
          ok: true,
          json: async () => ({
            sequence: 8,
            topologyVersion: 0,
            node: {
              id: "dialogue",
              active: true,
              transition: {
                transitionId: "transition:8:input:8:dialogue:0",
                sourceEventIds: ["input:8:dialogue:0"]
              }
            }
          })
        };
      }
      assert.equal(url, "/api/return-hub/commit");
      assert.deepEqual(JSON.parse(options.body), {
        submissionId,
        engineTransitionId: "transition:8:input:8:dialogue:0",
        engineSourceEventIds: ["input:8:dialogue:0"]
      });
      return confirmedReceipt(submissionId);
    }
  });

  assert.match(result.reading.textContent, /receipt was recorded/i);
  assert.match(result.reading.textContent, /details remain unvalidated/i);
  assert.equal(result.continuation.hidden, true);
  assert.equal("href" in result.continuation, false);
});

test("rejects Seed Return evidence whose Engine transition no longer matches", async () => {
  const submissionId = "55555555-5555-4555-8555-555555555555";
  let committed = false;
  const result = await loadReturnHub({
    state: {
      origin: "Seed Return",
      value: "dialogue",
      detail: "Stale evidence.",
      submissionId,
      engineTransitionId: "transition:old",
      engineSourceEventIds: ["input:old"]
    },
    fetch: async (url) => {
      if (url.startsWith("/api/engine/state/dialogue?")) {
        return {
          ok: true,
          json: async () => ({
            sequence: 9,
            node: {
              id: "dialogue",
              active: true,
              transition: {
                transitionId: "transition:new",
                sourceEventIds: ["input:new"]
              }
            }
          })
        };
      }
      committed = true;
      return confirmedReceipt(submissionId);
    }
  });

  assert.equal(committed, false);
  assert.match(result.reading.textContent, /D1 confirmation failed/);
  assert.equal(result.continuation.hidden, true);
});
