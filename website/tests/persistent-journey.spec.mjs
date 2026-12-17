import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const websiteRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
let server;
let base;

function contentType(file) {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js") || file.endsWith(".mjs")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".json")) return "application/json; charset=utf-8";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const relative = pathname === "/" ? "index.html" : pathname.slice(1);
    const target = path.resolve(websiteRoot, relative);
    if (!target.startsWith(websiteRoot + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(target);
      response.writeHead(200, { "Content-Type": contentType(target) }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("Shimmer to Engine-confirmed Seed to Return receipt survives refresh", async ({ page }) => {
  page.on("console", (message) => console.log("BROWSER", message.type(), message.text()));
  const contributionPayloads = [];
  const returnPayloads = [];
  const submissionId = "77777777-7777-4777-8777-777777777777";
  let engineSequence = 0;

  await page.addInitScript(({ submissionId }) => {
    const nativeRandomUUID = crypto.randomUUID.bind(crypto);
    crypto.randomUUID = () => submissionId || nativeRandomUUID();
  }, { submissionId });

  await page.route("http://127.0.0.1:8000/input/**", async (route) => {
    const body = route.request().postDataJSON();
    contributionPayloads.push(body);
    engineSequence += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok", recorded: true, responded: true })
    });
  });
  await page.route("http://127.0.0.1:8000/tick", async (route) => {
    const nodeId = "dialogues";
    const inputId = `input:${engineSequence}:${nodeId}:0`;
    const transitionId = `transition:${engineSequence}:${inputId}`;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sequence: engineSequence,
        nodes: {
          [nodeId]: {
            id: nodeId,
            active: true,
            transition: {
              transitionId,
              sourceEventIds: [inputId],
              pressure: { total: 0.05 }
            }
          }
        },
        worldstate: { tickId: `tick:${engineSequence}` },
        topologyVersion: 0
      })
    });
  });
  await page.route("**/state/dialogues**", async (route) => {
    const inputId = `input:${engineSequence}:dialogues:0`;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        nodeId: "dialogues",
        sequence: engineSequence,
        topologyVersion: 0,
        worldstate: { tickId: `tick:${engineSequence}` },
        transition: {
          transitionId: `transition:${engineSequence}:${inputId}`,
          sourceEventIds: [inputId]
        }
      })
    });
  });
  await page.route(`${base}/api/return-hub/commit`, async (route) => {
    const payload = route.request().postDataJSON();
    returnPayloads.push(payload);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: {
          submissionId: payload.submissionId,
          status: "awaiting_validation",
          updatedAt: "2026-12-17T00:00:00.000Z",
          ...(payload.engineTransitionId
            ? {
                engineTransitionId: payload.engineTransitionId,
                engineSourceEventIds: payload.engineSourceEventIds
              }
            : {})
        }
      })
    });
  });

  for (const route of [
    "/index.html",
    "/housegarden.html",
    "/environment/herbroom.html",
    "/environment/basin.html",
    "/dialogues.html"
  ]) {
    const response = await page.goto(`${base}${route}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(`${base}${route}`);
  }

  const contribution = page.locator("[data-threshold-contribution]");
  await expect(contribution).toBeVisible();
  await expect(contribution).toContainText("Offer a dialogue seed");
  await contribution.click();
  await expect(page.getByRole("button", { name: "The Seed is carried" })).toBeDisabled();
  const accessState = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("threshold.access.flow.v3"))
  );
  assertJourneySeed(accessState);

  await page.goto(`${base}/index.html`);
  const returnedState = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("threshold.access.flow.v3"))
  );
  expect(returnedState.seed).toBeNull();
  expect(returnedState.returnedSeeds).toEqual(["dialogue"]);
  await expect(page.locator("[data-hub-seed-archive]")).toBeVisible();

  const returnEvidence = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("threshold-return-state"))
  );
  expect(returnEvidence.engineNodeId).toBe("dialogues");
  await page.goto(`${base}/hub.html`);
  await expect(page.locator("[data-hub-return-reading]")).toContainText("receipt was recorded");
  await expect(page.locator("[data-hub-return-reading]")).toContainText("unvalidated");

  await page.reload();
  await expect(page.locator("[data-hub-return-reading]")).toContainText("receipt was recorded");
  expect(contributionPayloads).toEqual([{ type: "node.activate" }]);
  expect(returnPayloads.length).toBeGreaterThanOrEqual(2);
  expect(returnPayloads[0]).toMatchObject({
    submissionId,
    engineTransitionId: "transition:1:input:1:dialogues:0",
    engineSourceEventIds: ["input:1:dialogues:0"]
  });
});

function assertJourneySeed(state) {
  expect(state.shimmer).toBe(true);
  expect(state.seed).toEqual({
    chamber: "dialogue",
    engineNodeId: "dialogues",
    transitionId: "transition:1:input:1:dialogues:0",
    sourceEventIds: ["input:1:dialogues:0"]
  });
}
