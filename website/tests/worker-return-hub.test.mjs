import assert from "node:assert/strict";
import test from "node:test";

import worker from "../../worker.js";

function createD1({ failBatch = false } = {}) {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          return rows.get(this.values[0]) || null;
        }
      };
    },
    async batch(statements) {
      assert.equal(statements.length, 2);
      assert.match(statements[0].sql, /INSERT INTO return_hub_state/);
      assert.match(statements[1].sql, /SELECT session_id, submission_id/);
      if (failBatch) {
        return [
          { success: false, results: [] },
          { success: false, results: [] }
        ];
      }

      const [
        sessionId,
        submissionId,
        updatedAt,
        engineTransitionId,
        engineSourceEventIds
      ] = statements[0].values;
      const current = rows.get(sessionId);
      if (!current || current.submission_id !== submissionId) {
        rows.set(sessionId, {
          session_id: sessionId,
          submission_id: submissionId,
          status: "awaiting_validation",
          updated_at: updatedAt,
          engine_transition_id: engineTransitionId || null,
          engine_source_event_ids: engineSourceEventIds || "[]"
        });
      }
      return [
        { success: true, results: [] },
        { success: true, results: [rows.get(sessionId)] }
      ];
    }
  };
}

function commitRequest(submissionId, headers = {}) {
  return new Request("https://threshold.example/api/return-hub/commit", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://threshold.example",
      ...headers
    },
    body: JSON.stringify({ submissionId })
  });
}

test("fails closed when the Return Hub D1 binding is absent", async () => {
  const response = await worker.fetch(
    commitRequest("11111111-1111-4111-8111-111111111111"),
    {}
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /persistence is not configured/);
  assert.equal(response.headers.get("set-cookie"), null);
});

test("commits an opaque, session-scoped receipt in one D1 batch", async () => {
  const database = createD1();
  const submissionId = "22222222-2222-4222-8222-222222222222";
  const response = await worker.fetch(
    commitRequest(submissionId),
    { RETURN_HUB_DB: database }
  );
  const payload = await response.json();
  const setCookie = response.headers.get("set-cookie");
  const sessionId = setCookie?.match(/threshold_return_session=([^;]+)/)?.[1];

  assert.equal(response.status, 200);
  assert.deepEqual(payload.state, {
    submissionId,
    status: "awaiting_validation",
    updatedAt: database.rows.get(sessionId).updated_at
  });
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.equal(database.rows.size, 1);
  assert.deepEqual(
    Object.keys(database.rows.get(sessionId)).sort(),
    [
      "engine_source_event_ids",
      "engine_transition_id",
      "session_id",
      "status",
      "submission_id",
      "updated_at"
    ]
  );

  const stateResponse = await worker.fetch(
    new Request("https://threshold.example/api/return-hub/state", {
      headers: { cookie: `threshold_return_session=${sessionId}` }
    }),
    { RETURN_HUB_DB: database }
  );
  assert.equal(stateResponse.status, 200);
  assert.deepEqual((await stateResponse.json()).state, payload.state);
});

test("retries the same receipt idempotently and does not store presentation text", async () => {
  const database = createD1();
  const submissionId = "33333333-3333-4333-8333-333333333333";
  const first = await worker.fetch(
    commitRequest(submissionId),
    { RETURN_HUB_DB: database }
  );
  const firstPayload = await first.json();
  const sessionId = first.headers.get("set-cookie")
    ?.match(/threshold_return_session=([^;]+)/)?.[1];
  const originalUpdatedAt = firstPayload.state.updatedAt;

  const retry = await worker.fetch(
    commitRequest(submissionId, {
      cookie: `threshold_return_session=${sessionId}`
    }),
    { RETURN_HUB_DB: database }
  );
  const retryPayload = await retry.json();

  assert.equal(retry.status, 200);
  assert.equal(retry.headers.get("set-cookie"), null);
  assert.equal(retryPayload.state.updatedAt, originalUpdatedAt);
  assert.equal(database.rows.size, 1);
});

test("does not claim a commit when D1 rejects the batch", async () => {
  const database = createD1({ failBatch: true });
  const response = await worker.fetch(
    commitRequest("44444444-4444-4444-8444-444444444444"),
    { RETURN_HUB_DB: database }
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /could not be confirmed/);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(database.rows.size, 0);
});

test("rejects cross-origin writes and malformed submission identifiers", async () => {
  const database = createD1();
  const crossOrigin = await worker.fetch(
    commitRequest("55555555-5555-4555-8555-555555555555", {
      origin: "https://elsewhere.example"
    }),
    { RETURN_HUB_DB: database }
  );
  assert.equal(crossOrigin.status, 403);

  const malformed = await worker.fetch(
    commitRequest("not-a-uuid"),
    { RETURN_HUB_DB: database }
  );
  assert.equal(malformed.status, 400);
  assert.equal(database.rows.size, 0);
});

test("persists Engine transition provenance with the opaque receipt", async () => {
  const database = createD1();
  const submissionId = "66666666-6666-4666-8666-666666666666";
  const response = await worker.fetch(
    new Request("https://threshold.example/api/return-hub/commit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://threshold.example"
      },
      body: JSON.stringify({
        submissionId,
        engineTransitionId: "transition:8:input:8:dialogues:0",
        engineSourceEventIds: ["input:8:dialogues:0"]
      })
    }),
    {
      RETURN_HUB_DB: database,
      RETURN_HUB_ENGINE_PROVENANCE: "enabled"
    }
  );

  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).state, {
    submissionId,
    status: "awaiting_validation",
    updatedAt: [...database.rows.values()][0].updated_at,
    engineTransitionId: "transition:8:input:8:dialogues:0",
    engineSourceEventIds: ["input:8:dialogues:0"]
  });
});

test("keeps the legacy receipt schema operational before provenance migration", async () => {
  const database = createD1();
  const response = await worker.fetch(
    commitRequest("77777777-7777-4777-8777-777777777777"),
    { RETURN_HUB_DB: database }
  );

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload.state).sort(), [
    "status",
    "submissionId",
    "updatedAt"
  ]);
  const row = [...database.rows.values()][0];
  assert.equal(row.engine_transition_id, null);
  assert.equal(row.engine_source_event_ids, "[]");
});
