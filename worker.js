const VERSION = "2026-09-13b";

function destinationUnavailable() {
  return new Response("Threshold destination unavailable.", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

function isHubDocument(body) {
  return body.includes("<title>Threshold Hub - Entry</title>")
    && body.includes('<main class="entry-shell">');
}

const GROUPS = [
  {
    key: "identity",
    label: "Identity",
    queries: ["ethos:identity", "tag:ethos:identity", "identity ethos", "identity resonance"]
  },
  {
    key: "alignment",
    label: "Alignment",
    queries: ["ethos:alignment", "tag:ethos:alignment", "alignment ethos", "harmonic alignment"]
  },
  {
    key: "behavior",
    label: "Behavior",
    queries: ["ethos:behavior", "tag:ethos:behavior", "behavior ethos", "conduct protocol"]
  },
  {
    key: "invitation",
    label: "Invitation",
    queries: ["ethos:invitation", "tag:ethos:invitation", "invitation ethos", "threshold invitation"]
  },
  {
    key: "ghost",
    label: "Ghost",
    queries: ["ethos:ghost", "tag:ethos:ghost", "ghost ethos", "theghost"]
  }
];

const BASE_QUERIES = [
  "ethos",
  "path:ethyl",
  "path:ethos",
  "archetype",
  "resonance",
  "alignment",
  "invitation",
  "ghost"
];

let cachedSearchIndex = null;
let cachedPngIndex = null;
let cachedPngMap = null;
let cachedRouteLayers = null;
const cachedCorpora = new Map();
const cachedChambers = new Map();
const RETURN_HUB_SESSION_COOKIE = "threshold_return_session";
const RETURN_HUB_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, responseHeaders = {}) {
  const payload = data && typeof data === "object" && !Array.isArray(data)
    ? { version: VERSION, ...data }
    : data;
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...responseHeaders
    }
  });
}

function returnHubSessionId(request) {
  const cookiePrefix = `${RETURN_HUB_SESSION_COOKIE}=`;
  const cookie = (request.headers.get("cookie") || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookiePrefix));
  const sessionId = cookie?.slice(cookiePrefix.length);
  return sessionId && RETURN_HUB_UUID_PATTERN.test(sessionId) ? sessionId : null;
}

function publicReturnHubState(row) {
  if (!row) {
    return null;
  }
  const state = {
    submissionId: row.submission_id,
    status: row.status,
    updatedAt: row.updated_at
  };
  if (row.engine_transition_id) {
    let sourceEventIds = [];
    try {
      sourceEventIds = JSON.parse(row.engine_source_event_ids || "[]");
    } catch {
      sourceEventIds = [];
    }
    state.engineTransitionId = row.engine_transition_id;
    state.engineSourceEventIds = sourceEventIds;
  }
  return state;
}

async function handleEngineRequest(request, env, trace) {
    const url = new URL(request.url);
    const isTick = url.pathname === "/api/engine/tick";
    const inputMatch = url.pathname.match(/^\/api\/engine\/input\/([A-Za-z0-9._-]+)$/);
    const stateMatch = url.pathname.match(/^\/api\/engine\/state\/([A-Za-z0-9._-]+)$/);
    if (!isTick && !inputMatch && !stateMatch) {
      return null;
    }
    if ((isTick || stateMatch) && request.method !== "GET") {
      return json({ error: "Method not allowed" }, 405, { allow: "GET" });
    }
    if (inputMatch && request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, { allow: "POST" });
    }
    if (!env.ENGINE_API_ORIGIN) {
      log("error", "engine.unavailable", trace, { reason: "origin-not-configured" });
      return json({ error: "Engine persistence is not configured" }, 503);
    }
    if (inputMatch) {
      const origin = request.headers.get("origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Cross-origin Engine writes are not allowed" }, 403);
      }
      if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) {
        return json({ error: "Engine writes require JSON" }, 415);
      }
    }

    let target;
    try {
      target = new URL(env.ENGINE_API_ORIGIN);
    } catch {
      log("error", "engine.unavailable", trace, { reason: "invalid-origin" });
      return json({ error: "Engine persistence is not configured" }, 503);
    }
    target.pathname = isTick
      ? "/tick"
      : stateMatch
        ? `/state/${stateMatch[1]}`
        : `/input/${inputMatch[1]}`;
    target.search = stateMatch ? url.search : "";
    const headers = new Headers({
      accept: "application/json"
    });
    if (inputMatch) {
      headers.set("content-type", "application/json");
      const body = await request.text();
      if (body.length > 4096) return json({ error: "Engine intent is too large" }, 413);
      request = new Request(target, {
        method: "POST",
        headers,
        body
      });
    } else {
      request = new Request(target, { method: "GET", headers });
    }
    if (env.ENGINE_API_TOKEN) {
      request.headers.set("authorization", `Bearer ${env.ENGINE_API_TOKEN}`);
    }
    try {
      const response = await fetch(request);
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("cache-control", "no-store");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      log("error", "engine.unavailable", trace, {
        error: error?.message || "unknown error"
      });
      return json({ error: "Engine unavailable" }, 503);
    }
}

function returnHubCookie(sessionId, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${RETURN_HUB_SESSION_COOKIE}=${sessionId}; Path=/api/return-hub; HttpOnly; SameSite=Lax${secure}`;
}

async function handleReturnHubRequest(request, env, trace) {
  const url = new URL(request.url);
  const isStateRoute = url.pathname === "/api/return-hub/state";
  const isCommitRoute = url.pathname === "/api/return-hub/commit";
  const provenanceEnabled = env.RETURN_HUB_ENGINE_PROVENANCE === "enabled";

  if (!isStateRoute && !isCommitRoute) {
    return url.pathname.startsWith("/api/return-hub/")
      ? json({ error: "Return Hub endpoint not found" }, 404)
      : null;
  }
  if (isStateRoute && request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET" });
  }
  if (isCommitRoute && request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }
  if (!env.RETURN_HUB_DB
    || typeof env.RETURN_HUB_DB.prepare !== "function"
    || typeof env.RETURN_HUB_DB.batch !== "function") {
    log("error", "return_hub.database_unavailable", trace);
    return json({ error: "Return Hub persistence is not configured" }, 503);
  }

  if (isStateRoute) {
    const sessionId = returnHubSessionId(request);
    if (!sessionId) {
      return json({ state: null });
    }
    try {
      const row = await env.RETURN_HUB_DB
        .prepare(provenanceEnabled
          ? "SELECT submission_id, status, updated_at, engine_transition_id, engine_source_event_ids FROM return_hub_state WHERE session_id = ?"
          : "SELECT submission_id, status, updated_at FROM return_hub_state WHERE session_id = ?")
        .bind(sessionId)
        .first();
      return json({ state: publicReturnHubState(row) });
    } catch (error) {
      log("error", "return_hub.state_read_failed", trace, {
        error: error?.message || "unknown error"
      });
      return json({ error: "Return Hub state could not be read" }, 503);
    }
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) {
    return json({ error: "Cross-origin Return Hub writes are not allowed" }, 403);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) {
    return json({ error: "Return Hub commits require JSON" }, 415);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    return json({ error: "Return Hub commit is too large" }, 413);
  }

  let payload;
  try {
    const body = await request.text();
    if (body.length > 4096) {
      return json({ error: "Return Hub commit is too large" }, 413);
    }
    payload = JSON.parse(body);
  } catch {
    return json({ error: "Return Hub commit must contain valid JSON" }, 400);
  }
  if (!RETURN_HUB_UUID_PATTERN.test(payload?.submissionId || "")) {
    return json({ error: "A valid submissionId is required" }, 400);
  }
  const engineTransitionId = typeof payload.engineTransitionId === "string"
    && payload.engineTransitionId.length <= 160
    ? payload.engineTransitionId
    : null;
  const engineSourceEventIds = Array.isArray(payload.engineSourceEventIds)
    ? payload.engineSourceEventIds.filter((id) =>
      typeof id === "string" && id.length > 0 && id.length <= 160
    ).slice(0, 16)
    : [];
  if (provenanceEnabled && (
    (engineTransitionId && engineSourceEventIds.length === 0)
    || (!engineTransitionId && engineSourceEventIds.length > 0)
  )) {
    return json({ error: "Engine transition provenance must be complete" }, 400);
  }

  const existingSessionId = returnHubSessionId(request);
  const sessionId = existingSessionId || crypto.randomUUID();
  const updatedAt = new Date().toISOString();
  try {
    const results = await env.RETURN_HUB_DB.batch([
      env.RETURN_HUB_DB.prepare(provenanceEnabled ? `
        INSERT INTO return_hub_state (session_id, submission_id, status, updated_at, engine_transition_id, engine_source_event_ids)
        VALUES (?, ?, 'awaiting_validation', ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
          submission_id = excluded.submission_id,
          status = excluded.status,
          updated_at = excluded.updated_at,
          engine_transition_id = excluded.engine_transition_id,
          engine_source_event_ids = excluded.engine_source_event_ids
        WHERE return_hub_state.submission_id <> excluded.submission_id
      ` : `
        INSERT INTO return_hub_state (session_id, submission_id, status, updated_at)
        VALUES (?, ?, 'awaiting_validation', ?)
        ON CONFLICT(session_id) DO UPDATE SET
          submission_id = excluded.submission_id,
          status = excluded.status,
          updated_at = excluded.updated_at
        WHERE return_hub_state.submission_id <> excluded.submission_id
      `).bind(...(provenanceEnabled ? [
        sessionId,
        payload.submissionId,
        updatedAt,
        engineTransitionId,
        JSON.stringify(engineSourceEventIds)
      ] : [sessionId, payload.submissionId, updatedAt])),
      env.RETURN_HUB_DB
        .prepare(provenanceEnabled
          ? "SELECT session_id, submission_id, status, updated_at, engine_transition_id, engine_source_event_ids FROM return_hub_state WHERE session_id = ?"
          : "SELECT session_id, submission_id, status, updated_at FROM return_hub_state WHERE session_id = ?")
        .bind(sessionId)
    ]);

    if (!Array.isArray(results)
      || results.length !== 2
      || results.some((result) => result?.success !== true)) {
      throw new Error("D1 did not confirm every Return Hub batch statement");
    }
    const row = results[1]?.results?.[0];
    if (!row
      || row.session_id !== sessionId
      || row.submission_id !== payload.submissionId
      || row.status !== "awaiting_validation") {
      log("warn", "return_hub.commit_superseded", trace);
      return json({ error: "Return Hub commit was superseded" }, 409);
    }

    const headers = existingSessionId
      ? {}
      : { "set-cookie": returnHubCookie(sessionId, request) };
    return json({ state: publicReturnHubState(row) }, 200, headers);
  } catch (error) {
    log("error", "return_hub.commit_failed", trace, {
      error: error?.message || "unknown error"
    });
    return json({ error: "Return Hub commit could not be confirmed" }, 503);
  }
}

function normalizeRoute(value) {
  if (!value) {
    return "";
  }
  let route;
  try {
    route = new URL(String(value).trim(), "https://threshold.local").pathname;
  } catch {
    return "";
  }
  if (!route.startsWith("/")) {
    route = "/" + route;
  }
  return route.length > 1 ? route.replace(/\/+$/, "") : route;
}

async function loadRouteLayers(env, request) {
  if (cachedRouteLayers) {
    return cachedRouteLayers;
  }
  const target = new URL("/config/route-layers.json", request.url);
  const response = await env.ASSETS.fetch(new Request(target.toString()));
  if (!response.ok) {
    throw new Error("route layers unavailable (" + response.status + ")");
  }
  cachedRouteLayers = await response.json();
  return cachedRouteLayers;
}

function traceFor(request) {
  return {
    requestId: request.headers.get("cf-ray") || crypto.randomUUID(),
    method: request.method,
    path: new URL(request.url).pathname,
    startedAt: Date.now()
  };
}

function log(level, event, trace, data = {}) {
  const writer = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  writer({
    version: VERSION,
    event,
    requestId: trace.requestId,
    method: trace.method,
    path: trace.path,
    ...data
  });
}

function withTraceHeaders(response, trace) {
  const headers = new Headers(response.headers);
  headers.set("x-threshold-version", VERSION);
  headers.set("x-request-id", trace.requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

const PROGRESSION_COOKIE = "threshold_progression";
const PROTECTED_ACTIVATIONS = new Set(["dialogues", "contributions"]);

function base64UrlEncode(value) {
  const bytes = value instanceof Uint8Array ? value : new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function readCookie(request, name) {
  const source = request.headers.get("cookie") || "";
  const prefix = `${name}=`;
  const match = source.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return match ? match.slice(prefix.length) : "";
}

async function signProgression(payload, secret) {
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encoded));
  return `${encoded}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function verifyProgression(request, secret) {
  const token = readCookie(request, PROGRESSION_COOKIE);
  const [encoded, suppliedSignature] = token.split(".");
  if (!encoded || !suppliedSignature || !secret) {
    return { seedPlanted: false };
  }

  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(encoded.length / 4) * 4, "=");
    const progression = JSON.parse(atob(padded));
    const expected = await signProgression(progression, secret);
    return expected === token ? progression : { seedPlanted: false };
  } catch {
    return { seedPlanted: false };
  }
}

function progressionResponse(payload, cookie) {
  return new Response(JSON.stringify({ version: VERSION, ...payload }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "set-cookie": `${PROGRESSION_COOKIE}=${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`
    }
  });
}

async function activateNode(request, env, trace) {
  const body = await request.json();
  const spoke = String(body?.spoke || "").replace(/[^a-z0-9-]/g, "");
  const activation = String(body?.activation || "").replace(/[^a-zA-Z0-9_-]/g, "");
  log("info", "node.activate.request", trace, { spoke, activation });
  if (!spoke || !activation) {
    log("warn", "node.activate.rejected", trace, { reason: "missing-fields" });
    return json({ error: "spoke and activation are required" }, 400);
  }

  if (PROTECTED_ACTIVATIONS.has(activation)) {
    const progression = await verifyProgression(request, env.SEED_SECRET);
    log("info", "node.activate.protected", trace, {
      activation,
      seedPlanted: progression.seedPlanted === true
    });
    if (!progression.seedPlanted) {
      log("warn", "node.activate.denied", trace, { activation });
      return json({ error: "plant a seed to activate this node" }, 403);
    }
    return json({
      id: activation,
      fib: 3,
      spoke,
      entry: null,
      kind: activation,
      choices: []
    });
  }

  if (!env.NODE_BUNDLES) {
    log("error", "node.activate.failed", trace, { reason: "node-storage-unavailable" });
    return json({ error: "node storage is unavailable" }, 503);
  }
  const key = `nodes/${spoke}/${activation}.json`;
  const object = await env.NODE_BUNDLES.get(key);
  if (!object) {
    log("warn", "node.activate.failed", trace, { reason: "not-found", key });
    return json({ error: "node not found" }, 404);
  }
  log("info", "node.activate.succeeded", trace, { key });
  return new Response(object.body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "private, no-store"
    }
  });
}

async function activateNodeAsset(url, env, trace) {
  if (!env.NODE_BUNDLES) {
    log("error", "node.asset.failed", trace, { reason: "node-storage-unavailable" });
    return json({ error: "node storage is unavailable" }, 503);
  }
  const match = url.pathname.match(/^\/api\/nodes\/assets\/([a-z0-9-]+)\/([a-zA-Z0-9_-]+)\/([^/]+)$/);
  if (!match) {
    log("warn", "node.asset.failed", trace, { reason: "invalid-path" });
    return json({ error: "invalid asset path" }, 400);
  }
  const key = `assets/${match[1]}/${match[2]}/${match[3]}`;
  const object = await env.NODE_BUNDLES.get(key);
  if (!object) {
    log("warn", "node.asset.failed", trace, { reason: "not-found", key });
    return json({ error: "asset not found" }, 404);
  }
  log("info", "node.asset.succeeded", trace, { key });
  const headers = new Headers();
  object.writeHttpMetadata?.(headers);
  headers.set("cache-control", "private, max-age=3600");
  if (object.httpEtag || object.etag) {
    headers.set("etag", object.httpEtag || object.etag);
  }
  return new Response(object.body, { headers });
}

async function helpWithDoug(request, trace) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    log("warn", "doug.help.rejected", trace, { reason: "invalid-json" });
    return json({ error: "Doug needs a readable question before he can find the right form." }, 400);
  }

  const query = String(payload?.query || "").trim();
  if (!query) {
    log("warn", "doug.help.rejected", trace, { reason: "missing-question" });
    return json({ error: "Doug needs a question before he can find the right form." }, 400);
  }

  log("info", "doug.help.succeeded", trace, { queryLength: query.length });
  return json({
    label: "Doug’s desk",
    answer: "I can start from where you are and make the next seam less sharp.",
    href: "/portal/motion",
    action: "Enter Motion"
  });
}

function normalizeText(value) {
  return String(value || "").toLowerCase();
}

function tokenizeQuery(query) {
  const source = String(query || "").trim();
  const terms = [];
  const fields = [];

  source.split(/\s+/).forEach((part) => {
    if (!part) {
      return;
    }
    const idx = part.indexOf(":");
    if (idx > 0) {
      const field = normalizeText(part.slice(0, idx)).replace(/[^a-z0-9_-]+/g, "");
      const value = normalizeText(part.slice(idx + 1)).replace(/[^a-z0-9_\/-]+/g, "");
      if (field && value) {
        fields.push({ field, value });
        return;
      }
    }
    const term = normalizeText(part).replace(/[^a-z0-9_\/-]+/g, "");
    if (term) {
      terms.push(term);
    }
  });

  return { terms, fields };
}

function nodeText(node) {
  const parts = [
    node?.id,
    node?.title,
    node?.path,
    node?.excerpt,
    Array.isArray(node?.tags) ? node.tags.join(" ") : "",
    Array.isArray(node?.links) ? node.links.join(" ") : "",
    Array.isArray(node?.backlinks) ? node.backlinks.join(" ") : "",
    Array.isArray(node?.tokens) ? node.tokens.join(" ") : ""
  ];
  return normalizeText(parts.join(" "));
}

function nodeMatchesField(node, field, value, text) {
  const tags = Array.isArray(node?.tags) ? node.tags.map((item) => normalizeText(item)) : [];
  const tokens = Array.isArray(node?.tokens) ? node.tokens.map((item) => normalizeText(item)) : [];
  const links = Array.isArray(node?.links) ? node.links.map((item) => normalizeText(item)) : [];
  const backlinks = Array.isArray(node?.backlinks) ? node.backlinks.map((item) => normalizeText(item)) : [];
  const path = normalizeText(node?.path);
  const title = normalizeText(node?.title);

  if (field === "tag" || field === "tags") {
    return tags.some((item) => item.includes(value) || item.replace(/^#/, "") === value);
  }
  if (field === "path") {
    return path.includes(value);
  }
  if (field === "title") {
    return title.includes(value);
  }
  if (field === "token" || field === "tokens") {
    return tokens.some((item) => item === value || item.includes(value));
  }
  if (field === "link" || field === "links") {
    return links.some((item) => item.includes(value));
  }
  if (field === "backlink" || field === "backlinks") {
    return backlinks.some((item) => item.includes(value));
  }

  return text.includes(value);
}

function scoreNode(node, parsed) {
  const text = nodeText(node);
  const title = normalizeText(node?.title);
  const path = normalizeText(node?.path);

  for (const condition of parsed.fields) {
    if (!nodeMatchesField(node, condition.field, condition.value, text)) {
      return -1;
    }
  }

  for (const term of parsed.terms) {
    if (!text.includes(term)) {
      return -1;
    }
  }

  let score = 0;
  parsed.fields.forEach((condition) => {
    score += 6;
    if (title.includes(condition.value)) score += 2;
    if (path.includes(condition.value)) score += 1;
  });

  parsed.terms.forEach((term) => {
    score += 4;
    if (title.includes(term)) score += 3;
    if (path.includes(term)) score += 2;
  });

  return score;
}

async function loadJsonAsset(env, request, assetPath) {
  const url = new URL(request.url);
  url.pathname = assetPath;
  url.search = "";

  const response = await env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  if (!response.ok) {
    throw new Error(`asset ${assetPath} unavailable (${response.status})`);
  }

  return response.json();
}

async function loadSearchIndex(env, request) {
  if (cachedSearchIndex) {
    return cachedSearchIndex;
  }
  cachedSearchIndex = await loadJsonAsset(env, request, "/vault-search-index.json");
  return cachedSearchIndex;
}

async function loadPngIndex(env, request) {
  if (cachedPngIndex) {
    return cachedPngIndex;
  }
  const payload = await loadJsonAsset(env, request, "/data/all-png-images.json");
  cachedPngIndex = Array.isArray(payload) ? payload.map((item) => String(item || "").replace(/\\/g, "/")) : [];
  return cachedPngIndex;
}

function searchNodes(nodes, query, limit = 120) {
  const parsed = tokenizeQuery(query);
  return nodes
    .map((node) => {
      const score = scoreNode(node, parsed);
      if (score < 0) {
        return null;
      }
      return { ...node, score };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return normalizeText(a.title).localeCompare(normalizeText(b.title));
    })
    .slice(0, Math.max(1, Number(limit || 120)));
}

function extractPngMentions(node) {
  const text = [node?.excerpt || "", node?.title || "", node?.path || ""].join("\n");
  const found = [];
  const matcher = /([a-z0-9 _\-]+\.png)/gi;
  let match = matcher.exec(text);
  while (match) {
    const value = normalizeText(match[1]).trim();
    if (value) {
      found.push(value);
    }
    match = matcher.exec(text);
  }
  return Array.from(new Set(found));
}

function buildPngMap(pngList) {
  if (cachedPngMap) {
    return cachedPngMap;
  }
  cachedPngMap = new Map();
  pngList.forEach((assetPath) => {
    const base = normalizeText(assetPath.split("/").pop() || "");
    if (base) {
      cachedPngMap.set(base, assetPath);
    }
  });
  return cachedPngMap;
}

function resolveAssetsForNode(node, pngList, maxItems = 8) {
  const mentions = extractPngMentions(node);
  if (!mentions.length) {
    return [];
  }

  const assets = [];
  const seen = new Set();
  const pngMap = buildPngMap(pngList);

  for (const mention of mentions) {
    if (assets.length >= maxItems) {
      break;
    }
    const match = pngMap.get(mention);
    if (!match || seen.has(match)) {
      continue;
    }
    seen.add(match);
    assets.push(match);
  }

  return assets;
}

function isEthosNode(node) {
  const text = nodeText(node);
  const signals = ["ethos", "ethyl", "archetype", "resonance", "alignment", "invitation", "ghost", "pulse", "identity"];
  return signals.some((signal) => text.includes(signal));
}

function groupKeywords(groupKey) {
  if (groupKey === "identity") return ["identity", "signature", "self", "echo"];
  if (groupKey === "alignment") return ["alignment", "coherence", "harmony", "resonance"];
  if (groupKey === "behavior") return ["behavior", "conduct", "motion", "protocol"];
  if (groupKey === "invitation") return ["invitation", "threshold", "welcome", "pathway"];
  return ["ghost", "theghost", "haunt", "shadow", "mirror"];
}

function scoreTextForGroup(text, groupKey) {
  let score = 0;
  groupKeywords(groupKey).forEach((keyword) => {
    if (text.includes(keyword)) {
      score += 2;
    }
  });
  if (text.includes("ethos") || text.includes("ethyl")) {
    score += 1;
  }
  return score;
}

function precomputeGroupScores(nodes) {
  return nodes.map((node) => {
    const text = nodeText(node);
    return {
      node,
      scores: Object.fromEntries(GROUPS.map((group) => [group.key, scoreTextForGroup(text, group.key)]))
    };
  });
}

function dedupeNodes(nodes) {
  const out = [];
  const seen = new Set();
  (nodes || []).forEach((node) => {
    const key = normalizeText(node?.path || node?.id || "");
    if (!key || seen.has(key)) {
      return;
    }
    seen.add(key);
    out.push(node);
  });
  return out;
}

function nodeKey(node) {
  return normalizeText(node?.path || node?.id || "");
}

function buildCorpus(nodes, limit) {
  if (cachedCorpora.has(limit)) {
    return cachedCorpora.get(limit);
  }
  const corpusRaw = [];
  BASE_QUERIES.forEach((query) => {
    searchNodes(nodes, query, limit).forEach((node) => corpusRaw.push(node));
  });
  const corpus = dedupeNodes(corpusRaw).filter(isEthosNode);
  cachedCorpora.set(limit, corpus);
  return corpus;
}

async function buildEthosChamberPayload(env, request, trace, limit = 220) {
  const startedAt = Date.now();
  if (cachedChambers.has(limit)) {
    const chamber = cachedChambers.get(limit);
    log("info", "ethos.chamber.timing", trace, {
      durationMs: Date.now() - startedAt,
      totalEthosAlignedNodes: chamber.totalEthosAlignedNodes,
      cacheHit: true,
      limit
    });
    return chamber;
  }

  const searchPayload = await loadSearchIndex(env, request);
  const nodes = Array.isArray(searchPayload?.nodes) ? searchPayload.nodes : [];
  const pngList = await loadPngIndex(env, request);

  const corpus = buildCorpus(nodes, limit);
  const candidatesByGroup = new Map();
  const allCandidates = [];
  GROUPS.forEach((group) => {
    const picked = [];
    group.queries.forEach((query) => {
      searchNodes(nodes, query, limit).forEach((node) => picked.push(node));
    });
    const candidates = dedupeNodes(picked.concat(corpus));
    candidatesByGroup.set(group.key, new Set(candidates.map(nodeKey)));
    allCandidates.push(...candidates);
  });
  const precomputed = precomputeGroupScores(dedupeNodes(allCandidates));

  const groups = {};
  GROUPS.forEach((group) => {
    const candidateKeys = candidatesByGroup.get(group.key);
    const groupNodes = precomputed
      .filter((item) => candidateKeys.has(nodeKey(item.node)) && item.scores[group.key] > 0)
      .map((item) => {
        const assets = resolveAssetsForNode(item.node, pngList, 8);
        return {
          id: item.node.id || "",
          title: item.node.title || "Untitled",
          path: item.node.path || "",
          excerpt: item.node.excerpt || "",
          tags: Array.isArray(item.node.tags) ? item.node.tags : [],
          links: Array.isArray(item.node.links) ? item.node.links : [],
          backlinks: Array.isArray(item.node.backlinks) ? item.node.backlinks : [],
          tokens: Array.isArray(item.node.tokens) ? item.node.tokens : [],
          score: item.scores[group.key],
          assets
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        return normalizeText(a.title).localeCompare(normalizeText(b.title));
      });

    groups[group.key] = {
      key: group.key,
      label: group.label,
      count: groupNodes.length,
      items: groupNodes
    };
  });

  const chamber = {
    generatedAt: new Date().toISOString(),
    totalEthosAlignedNodes: corpus.length,
    groups
  };
  cachedChambers.set(limit, chamber);
  log("info", "ethos.chamber.timing", trace, {
    durationMs: Date.now() - startedAt,
    totalEthosAlignedNodes: corpus.length,
    cacheHit: false,
    limit
  });
  return chamber;
}

export async function handleRequest(request, env, trace) {
  const url = new URL(request.url);

  if (url.pathname.startsWith("/api/return-hub/")) {
    return handleReturnHubRequest(request, env, trace);
  }
  if (url.pathname.startsWith("/api/engine/")) {
    return handleEngineRequest(request, env, trace);
  }
  if (url.pathname === "/portal/index.html") {
    return Response.redirect(new URL("/portal/", request.url), 308);
  }
  if (request.method === "GET" && /^\/portal\/.+\.html$/i.test(url.pathname)) {
    const staticUrl = new URL(request.url);
    staticUrl.pathname = url.pathname.slice("/portal".length);
    return Response.redirect(staticUrl, 308);
  }
  if (
    url.pathname.startsWith("/portal-dist/") ||
    url.pathname.startsWith("/generated-pages/") ||
    url.pathname.startsWith("/page-templates/") ||
    url.pathname.startsWith("/echoes/inventory/")
  ) {
    return new Response("Not found", { status: 404 });
  }

  const isPortalPath = url.pathname === "/portal" || url.pathname.startsWith("/portal/");
  const isWorldPath = url.pathname === "/world" || url.pathname.startsWith("/world/");
  if (request.method === "GET" && (isPortalPath || isWorldPath)) {
    if (url.pathname.startsWith("/portal/assets/")) {
      const diagnosticStarted = performance.now();
      const startedAt = new Date().toISOString();
      const assetUrl = new URL(request.url);
      assetUrl.pathname = "/portal-dist/assets/" + url.pathname.slice("/portal/assets/".length);
      const assetHeaders = new Headers(request.headers);
      assetHeaders.delete("if-none-match");
      assetHeaders.delete("if-modified-since");
      const assetFetchStarted = performance.now();
      const assetFetchStartedAt = new Date().toISOString();
      const response = await env.ASSETS.fetch(new Request(assetUrl, {
        method: "GET",
        headers: assetHeaders
      }));
      const assetFetchCompleted = performance.now();
      const assetFetchCompletedAt = new Date().toISOString();
      const upstreamContentType = response.headers.get("content-type") || "";
      const rejectionReason = !response.ok
        ? "upstream-status"
        : upstreamContentType.startsWith("text/html")
          ? "upstream-html-fallback"
          : null;
      const completed = performance.now();
      const completedAt = new Date().toISOString();
      console.log(JSON.stringify({
        diagnostic: "portal_asset",
        startedAt,
        assetFetchStartedAt,
        assetFetchCompletedAt,
        completedAt,
        assetFetchDurationMs:
          Math.round((assetFetchCompleted - assetFetchStarted) * 1000) / 1000,
        totalDurationMs:
          Math.round((completed - diagnosticStarted) * 1000) / 1000,
        request_path: url.pathname,
        rewritten_path: assetUrl.pathname,
        upstream_status: response.status,
        upstream_content_type: upstreamContentType,
        rejection_reason: rejectionReason,
        final_status: rejectionReason ? 404 : response.status
      }));
      if (rejectionReason) {
        return new Response("Portal asset unavailable.", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" }
        });
      }
      return response;
    }

    const portalUrl = new URL(request.url);
    const isShellRequest =
      url.pathname !== "/portal/favicon.svg" &&
      url.pathname !== "/portal/build-marker.json";
    if (url.pathname === "/portal/favicon.svg") {
      portalUrl.pathname = "/portal-dist/favicon.svg";
    } else if (url.pathname === "/portal/build-marker.json") {
      portalUrl.pathname = "/portal-dist/build-marker.json";
    } else {
      portalUrl.pathname = "/portal-dist/portal-shell.txt";
    }
    const shellHeaders = isShellRequest ? new Headers(request.headers) : null;
    const conditionalHeadersRemoved = [];
    if (shellHeaders) {
      for (const headerName of ["if-none-match", "if-modified-since"]) {
        if (shellHeaders.has(headerName)) {
          conditionalHeadersRemoved.push(headerName);
          shellHeaders.delete(headerName);
        }
      }
    }
    const shellDiagnosticStarted = isShellRequest ? performance.now() : null;
    const startedAt = isShellRequest ? new Date().toISOString() : null;
    const shellFetchStarted = isShellRequest ? performance.now() : null;
    const shellFetchStartedAt = isShellRequest ? new Date().toISOString() : null;
    const response = await env.ASSETS.fetch(isShellRequest
      ? new Request(portalUrl, { method: "GET", headers: shellHeaders })
      : new Request(portalUrl, request));
    if (isShellRequest) {
      const shellFetchCompleted = performance.now();
      const shellFetchCompletedAt = new Date().toISOString();
      const upstreamContentType = response.headers.get("content-type") || "";
      let body = "";
      let rejectionReason = null;
      if (response.status === 304) {
        rejectionReason = "unexpected-not-modified";
      } else if (!response.ok) {
        rejectionReason = "upstream-status";
      } else {
        body = await response.text();
        if (isHubDocument(body)) {
          rejectionReason = "entry-hub-document";
        }
      }
      const completed = performance.now();
      const completedAt = new Date().toISOString();
      console.log(JSON.stringify({
        diagnostic: "portal_shell",
        startedAt,
        shellFetchStartedAt,
        shellFetchCompletedAt,
        completedAt,
        shellFetchDurationMs:
          Math.round((shellFetchCompleted - shellFetchStarted) * 1000) / 1000,
        totalDurationMs:
          Math.round((completed - shellDiagnosticStarted) * 1000) / 1000,
        request_path: url.pathname,
        rewritten_path: portalUrl.pathname,
        conditional_headers_removed: conditionalHeadersRemoved,
        upstream_status: response.status,
        upstream_content_type: upstreamContentType,
        rejection_reason: rejectionReason,
        final_status: rejectionReason ? 404 : response.status
      }));
      if (rejectionReason) return destinationUnavailable();
      const headers = new Headers(response.headers);
      headers.set("content-type", "text/html; charset=utf-8");
      return new Response(body, { status: response.status, headers });
    }
    return response;
  }

  if (url.pathname === "/api/progression" && request.method === "GET") {
    const progression = await verifyProgression(request, env.SEED_SECRET);
    return json({ seedPlanted: progression.seedPlanted === true });
  }

  if (url.pathname === "/api/routes" && request.method === "GET") {
    try {
      const registry = await loadRouteLayers(env, request);
      const routes = Array.isArray(registry.routes) ? registry.routes : [];
      const byLayer = {};
      const byStatus = {};
      let unreturned = 0;
      for (const entry of routes) {
        byLayer[entry.layer] = (byLayer[entry.layer] || 0) + 1;
        byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
        if (entry.orphaned) {
          unreturned += 1;
        }
      }
      const requested = normalizeRoute(url.searchParams.get("url"));
      const payload = {
        revision: registry.revision || null,
        total: routes.length,
        unreturned,
        byLayer,
        byStatus,
        layers: (registry.layers || []).map((layer) => ({
          ...layer,
          count: byLayer[layer.id] || 0
        })),
        edge: registry.edge || null
      };
      if (requested) {
        const match = routes.find((entry) => entry.route === requested)
          || routes.find((entry) => entry.route === requested + "/")
          || null;
        payload.query = requested;
        payload.route = match;
        payload.found = Boolean(match);
      }
      log("info", "routes.layers.served", trace, {
        total: routes.length,
        query: requested || null
      });
      return json(payload);
    } catch (error) {
      log("error", "routes.layers.failed", trace, { error: error?.message || "unknown error" });
      return json({ error: error?.message || "route layers unavailable" }, 500);
    }
  }

    if (url.pathname === "/api/seeds/plant" && request.method === "POST") {
      if (!env.SEED_SECRET) {
        return json({ error: "seed signing is not configured" }, 503);
      }
      const body = await request.json();
      const spoke = String(body?.spoke || "").replace(/[^a-z0-9-]/g, "");
      if (!spoke) {
        return json({ error: "spoke is required" }, 400);
      }
      const progression = { seedPlanted: true, plantedAt: Date.now(), spoke };
      return progressionResponse(progression, await signProgression(progression, env.SEED_SECRET));
    }

    if (url.pathname === "/api/nodes/activate" && request.method === "POST") {
      return activateNode(request, env, trace);
    }

    if (url.pathname === "/api/doug/help" && request.method === "POST") {
      return helpWithDoug(request, trace);
    }

    if (url.pathname.startsWith("/api/nodes/assets/") && request.method === "GET") {
      return activateNodeAsset(url, env, trace);
    }

    if (url.pathname === "/api/ethos/chamber") {
      try {
        const limit = Number(url.searchParams.get("limit") || 220);
        const payload = await buildEthosChamberPayload(env, request, trace, limit);
        log("info", "ethos.chamber.succeeded", trace, {
          totalEthosAlignedNodes: payload.totalEthosAlignedNodes,
          groups: Object.keys(payload.groups)
        });
        return json(payload, 200);
      } catch (error) {
        log("error", "ethos.chamber.failed", trace, { error: error?.message || "unknown error" });
        return json({ error: error?.message || "ethos chamber query failed" }, 500);
      }
    }

    if (url.pathname === "/api/ethos/search") {
      try {
        const query = url.searchParams.get("q") || "ethos";
        const limit = Number(url.searchParams.get("limit") || 120);
        const searchPayload = await loadSearchIndex(env, request);
        const nodes = Array.isArray(searchPayload?.nodes) ? searchPayload.nodes : [];
        const results = searchNodes(nodes, query, limit);
        log("info", "ethos.search.succeeded", trace, {
          queryLength: query.length,
          count: results.length
        });
        return json({ query, count: results.length, results }, 200);
      } catch (error) {
        log("error", "ethos.search.failed", trace, { error: error?.message || "unknown error" });
        return json({ error: error?.message || "ethos search failed" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const trace = traceFor(request);
    log("info", "request.started", trace);
    try {
      const response = withTraceHeaders(await handleRequest(request, env, trace), trace);
      log("info", "request.completed", trace, {
        status: response.status,
        durationMs: Date.now() - trace.startedAt
      });
      return response;
    } catch (error) {
      log("error", "request.failed", trace, {
        error: error?.message || "unknown error",
        durationMs: Date.now() - trace.startedAt
      });
      throw error;
    }
  }
};
