import assert from "node:assert/strict";
import test from "node:test";

import { confirmContributionEngine } from "../scripts/contribution-engine.js";

test("contribution authority requires a state-changing Engine response", async () => {
  const original = {
    window: globalThis.window,
    CustomEvent: globalThis.CustomEvent,
    fetch: globalThis.fetch
  };
  globalThis.window = {
    location: { hostname: "www.thresholdstudiowebsite.org" },
    dispatchEvent() {}
  };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init.detail;
    }
  };
  let requestCount = 0;
  globalThis.fetch = async (url, options) => {
    requestCount += 1;
    if (requestCount === 1) {
      assert.equal(url, "/api/engine/input/dialogues");
      assert.deepEqual(JSON.parse(options.body), { type: "node.activate" });
      return Response.json({ status: "ok", responded: true });
    }
    assert.equal(url, "/api/engine/tick");
    return Response.json({
      sequence: 8,
      nodes: {
        dialogues: {
          transition: {
            transitionId: "transition:8:input:8:dialogues:0",
            sourceEventIds: ["input:8:dialogues:0"]
          }
        }
      }
    });
  };
  try {
    assert.deepEqual(
      await confirmContributionEngine({ topologyId: "dialogues" }, { dataset: {} }),
      {
        nodeId: "dialogues",
        transitionId: "transition:8:input:8:dialogues:0",
        sourceEventIds: ["input:8:dialogues:0"]
      }
    );
  } finally {
    globalThis.window = original.window;
    globalThis.CustomEvent = original.CustomEvent;
    globalThis.fetch = original.fetch;
  }
});
