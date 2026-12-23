import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import test, { before } from "node:test";

const root = new URL("../../", import.meta.url);
const run = promisify(execFile);

before(async () => {
  await run(process.execPath, ["scripts/build-pages.mjs", "--static"], {
    cwd: root
  });
});

test("configures the canonical project as Cloudflare Pages advanced mode", async () => {
  const wrangler = await readFile(new URL("wrangler.toml", root), "utf8");
  assert.match(wrangler, /^name = "threshold-studio-frontend"$/m);
  assert.match(wrangler, /^pages_build_output_dir = "\.\/website"$/m);
  assert.doesNotMatch(wrangler, /^main\s*=/m);
  assert.doesNotMatch(wrangler, /^\[observability\]$/m);
  assert.match(wrangler, /binding = "NODE_BUNDLES"/);
  assert.match(wrangler, /bucket_name = "threshold-node-bundles"/);
});

test("isolates preview delivery from the production Pages project and D1 database", async () => {
  const [production, preview, previewWorkflow] = await Promise.all([
    readFile(new URL("wrangler.toml", root), "utf8"),
    readFile(new URL("wrangler.preview.toml", root), "utf8"),
    readFile(new URL(".github/workflows/deploy-preview.yml", root), "utf8")
  ]);

  assert.match(production, /^name = "threshold-studio-frontend"$/m);
  assert.match(production, /database_id = "94058c71-1d98-4f0c-8db7-e61fb1ddd9bd"/);
  assert.match(preview, /^name = "threshold-studio-frontend-preview"$/m);
  assert.match(preview, /database_name = "threshold-return-hub-preview"/);
  assert.match(preview, /database_id = "62123312-fa1a-421e-9831-1b1b852438be"/);
  assert.doesNotMatch(preview, /94058c71-1d98-4f0c-8db7-e61fb1ddd9bd/);
  assert.match(previewWorkflow, /cp wrangler\.preview\.toml wrangler\.toml/);
  assert.match(previewWorkflow, /npm run package:preview/);
  assert.match(
    previewWorkflow,
    /pages deploy \$\{\{ runner\.temp \}\}\/threshold-preview-package --project-name=threshold-studio-frontend-preview/
  );
  assert.match(previewWorkflow, /head_repository\.full_name == github\.repository/);
});

test("build emits the canonical Worker into the Pages output directory", async () => {
  const source = await readFile(new URL("worker.js", root), "utf8");
  const output = await readFile(new URL("_worker.js", new URL("../", import.meta.url)), "utf8");
  assert.equal(output, source);
  assert.match(output, /return env\.ASSETS\.fetch\(request\)/);
  assert.match(output, /env\.NODE_BUNDLES/);
  assert.match(output, /env\.SEED_SECRET/);
});

test("builds the Portal bundle before publishing the CI artifact", async () => {
  const packageJson = JSON.parse(await readFile(new URL("package.json", root), "utf8"));

  assert.match(packageJson.scripts["build:ci"], /npm --prefix website\/portal run build:site/);
});

test("fails the deployment when Cloudflare credentials are missing", async () => {
  const workflow = await readFile(new URL(".github/workflows/deploy.yml", root), "utf8");

  assert.match(workflow, /if: env\.CLOUDFLARE_API_TOKEN == '' \|\| env\.CLOUDFLARE_ACCOUNT_ID == ''\s+run: \|\s+echo "::error::[^"]+"\s+exit 1/);
});