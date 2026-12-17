import assert from "node:assert/strict";
import test from "node:test";

import {
  confirmJourneyTransition,
  journeyReceiptFromEngineState
} from "../scripts/journey-authority.js";

test("projects only matching active Engine transitions into journey evidence", () => {
  const state = {
    sequence: 8,
    topologyVersion: 2,
    worldstate: { tickId: "tick:8" },
    node: {
      id: "dialogues",
      active: true,
      transition: {
        transitionId: "transition:8:input:8:dialogues:0",
        sourceEventIds: ["input:8:dialogues:0"]
      }
    }
  };

  assert.deepEqual(journeyReceiptFromEngineState(state, "dialogues"), {
    chamber: "dialogues",
    transitionId: "transition:8:input:8:dialogues:0",
    sourceEventIds: ["input:8:dialogues:0"],
    sequence: 8,
    topologyVersion: 2,
    worldTick: "tick:8"
  });
  assert.equal(journeyReceiptFromEngineState(state, "contact"), null);
});

test("confirms a transition by authoritative state lookup", async () => {
  const response = {
    sequence: 8,
    topologyVersion: 0,
    node: {
      id: "dialogues",
      active: true,
      transition: {
        transitionId: "transition:8:input:8:dialogues:0",
        sourceEventIds: ["input:8:dialogues:0"]
      }
    }
  };
  const receipt = await confirmJourneyTransition(
    "dialogues",
    "transition:8:input:8:dialogues:0",
    {
      fetchImpl: async (url) => {
        assert.match(url, /^\/api\/engine\/state\/dialogues\?transition_id=/);
        return Response.json(response);
      }
    }
  );

  assert.equal(receipt.transitionId, "transition:8:input:8:dialogues:0");
});
