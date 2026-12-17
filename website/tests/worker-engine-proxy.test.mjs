import assert from "node:assert/strict";
import test from "node:test";

import worker from "../../worker.js";

test("fails closed when the Engine origin is not configured", async () => {
  const response = await worker.fetch(
    new Request("https://threshold.example/api/engine/tick"),
    {}
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /persistence is not configured/);
});

test("proxies Engine tick with no-store and server-only authorization", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (request) => {
    calls.push(request);
    return Response.json({ sequence: 4, worldstate: { tickId: "tick:4" } });
  };
  try {
    const response = await worker.fetch(
      new Request("https://threshold.example/api/engine/tick"),
      {
        ENGINE_API_ORIGIN: "https://engine.internal.example",
        ENGINE_API_TOKEN: "server-secret"
      }
    );

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://engine.internal.example/tick");
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].headers.get("authorization"), "Bearer server-secret");
    assert.deepEqual(await response.json(), {
      sequence: 4,
      worldstate: { tickId: "tick:4" }
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("proxies canonical Engine input and rejects cross-origin writes", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (request) => {
    calls.push(request);
    return Response.json({ status: "ok", responded: true });
  };
  try {
    const response = await worker.fetch(
      new Request("https://threshold.example/api/engine/input/basin", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://threshold.example"
        },
        body: JSON.stringify({ type: "node.activate" })
      }),
      { ENGINE_API_ORIGIN: "https://engine.internal.example" }
    );
    const rejected = await worker.fetch(
      new Request("https://threshold.example/api/engine/input/basin", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://elsewhere.example"
        },
        body: JSON.stringify({ type: "node.activate" })
      }),
      { ENGINE_API_ORIGIN: "https://engine.internal.example" }
    );

    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://engine.internal.example/input/basin");
    assert.deepEqual(await calls[0].clone().json(), { type: "node.activate" });
    assert.equal(rejected.status, 403);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects unsupported methods and oversized Engine intents", async () => {
  const tooLarge = await worker.fetch(
    new Request("https://threshold.example/api/engine/input/basin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "x".repeat(4096) })
    }),
    { ENGINE_API_ORIGIN: "https://engine.internal.example" }
  );
  const wrongMethod = await worker.fetch(
    new Request("https://threshold.example/api/engine/tick", { method: "POST" }),
    { ENGINE_API_ORIGIN: "https://engine.internal.example" }
  );

  assert.equal(tooLarge.status, 413);
  assert.equal(wrongMethod.status, 405);
});

test("proxies authoritative node state lookup with transition query", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (request) => {
    calls.push(request);
    return Response.json({
      nodeId: "dialogues",
      sequence: 8,
      topologyVersion: 0,
      transition: {
        transitionId: "transition:8:input:8:dialogues:0"
      }
    });
  };
  try {
    const response = await worker.fetch(
      new Request("https://threshold.example/api/engine/state/dialogues?transition_id=transition%3A8%3Ainput%3A8%3Adialogues%3A0"),
      { ENGINE_API_ORIGIN: "https://engine.internal.example" }
    );

    assert.equal(response.status, 200);
    assert.equal(calls[0].url, "https://engine.internal.example/state/dialogues?transition_id=transition%3A8%3Ainput%3A8%3Adialogues%3A0");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
