import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";

import {
  MAX_BROWSER_UPLOAD_FILES,
  packagePagesPreview,
  PREVIEW_DATABASE_ID,
  PREVIEW_PROJECT,
  PRODUCTION_DATABASE_ID,
} from "../../tools/package-pages-preview.mjs";

async function fixture() {
  const sourceRoot = await mkdtemp(resolve(tmpdir(), "threshold-preview-source-"));
  const outputParent = await mkdtemp(resolve(tmpdir(), "threshold-preview-output-"));
  await mkdir(resolve(sourceRoot, "website", "portal-dist", "assets"), { recursive: true });
  await mkdir(resolve(sourceRoot, "website", "portal"), { recursive: true });
  await mkdir(resolve(sourceRoot, "website", "src", "portal"), { recursive: true });
  await mkdir(resolve(sourceRoot, "website", "tests"), { recursive: true });
  await mkdir(resolve(sourceRoot, "website", ".vscode"), { recursive: true });
  await mkdir(resolve(sourceRoot, "website", "scripts"), { recursive: true });
  await writeFile(resolve(sourceRoot, "worker.js"), "export default {};\n");
  await writeFile(resolve(sourceRoot, "website", "_worker.js"), "stale\n");
  await writeFile(resolve(sourceRoot, "website", "index.html"), "<!doctype html>\n");
  await writeFile(resolve(sourceRoot, "website", "portal-dist", "index.html"), "<div>Portal</div>\n");
  await writeFile(resolve(sourceRoot, "website", "portal-dist", "portal-shell.txt"), "<div>Portal</div>\n");
  await writeFile(resolve(sourceRoot, "website", "portal-dist", "build-marker.json"), '{"commit":"fixture"}\n');
  await writeFile(resolve(sourceRoot, "website", "portal-dist", "assets", "Rava-fixture.js"), "export default 'Rava';\n");
  await writeFile(resolve(sourceRoot, "website", "scripts", "runtime.js"), "export const runtime = true;\n");
  await writeFile(resolve(sourceRoot, "website", "portal", "node_modules"), "development only\n");
  await writeFile(resolve(sourceRoot, "website", "src", "portal", "Source.jsx"), "development only\n");
  await writeFile(resolve(sourceRoot, "website", "tests", "deployment.test.mjs"), `production ${PRODUCTION_DATABASE_ID}\n`);
  await writeFile(resolve(sourceRoot, "website", ".vscode", "settings.json"), "{}\n");
  await writeFile(resolve(sourceRoot, "wrangler.preview.toml"), [
    `name = "${PREVIEW_PROJECT}"`,
    "[[d1_databases]]",
    'binding = "RETURN_HUB_DB"',
    'database_name = "threshold-return-hub-preview"',
    `database_id = "${PREVIEW_DATABASE_ID}"`,
    "",
  ].join("\n"));
  return {
    sourceRoot,
    outputParent,
    firstOutput: resolve(outputParent, "first"),
    secondOutput: resolve(outputParent, "second"),
  };
}

test("packages the same retained runtime bytes deterministically", async () => {
  const fixtureRoot = await fixture();
  const first = await packagePagesPreview({
    sourceRoot: fixtureRoot.sourceRoot,
    outputDirectory: fixtureRoot.firstOutput,
  });
  const second = await packagePagesPreview({
    sourceRoot: fixtureRoot.sourceRoot,
    outputDirectory: fixtureRoot.secondOutput,
  });

  assert.equal(first.fileCount, second.fileCount);
  assert.equal(first.packageSha256, second.packageSha256);
  assert.deepEqual(first.files, second.files);
  assert.ok(first.fileCount < MAX_BROWSER_UPLOAD_FILES);
  assert.equal(
    await readFile(resolve(fixtureRoot.firstOutput, "scripts", "runtime.js"), "utf8"),
    await readFile(resolve(fixtureRoot.secondOutput, "scripts", "runtime.js"), "utf8")
  );
  assert.equal(
    await readFile(resolve(fixtureRoot.firstOutput, "portal-dist", "assets", "Rava-fixture.js"), "utf8"),
    "export default 'Rava';\n"
  );
  assert.equal(
    await readFile(resolve(fixtureRoot.firstOutput, "portal", "cave-corridor"), "utf8"),
    "<div>Portal</div>\n"
  );
  assert.equal(
    await readFile(resolve(fixtureRoot.firstOutput, "_worker.js"), "utf8"),
    "export default {};\n"
  );
});

test("rejects production D1 configuration before creating output", async () => {
  const fixtureRoot = await fixture();
  await writeFile(
    resolve(fixtureRoot.sourceRoot, "wrangler.preview.toml"),
    `name = "${PREVIEW_PROJECT}"\ndatabase_id = "${PRODUCTION_DATABASE_ID}"\n`
  );

  await assert.rejects(
    packagePagesPreview({
      sourceRoot: fixtureRoot.sourceRoot,
      outputDirectory: fixtureRoot.firstOutput,
    }),
    /production D1 UUID/
  );
  await assert.rejects(readFile(fixtureRoot.firstOutput), /ENOENT/);
});

test("rejects source symlinks without publishing a partial package", async (context) => {
  const fixtureRoot = await fixture();
  try {
    await symlink(
      resolve(fixtureRoot.sourceRoot, "website", "scripts", "runtime.js"),
      resolve(fixtureRoot.sourceRoot, "website", "linked-runtime.js")
    );
  } catch (error) {
    if (error.code === "EPERM") return context.skip("Symlink creation is unavailable on this host.");
    throw error;
  }

  await assert.rejects(
    packagePagesPreview({
      sourceRoot: fixtureRoot.sourceRoot,
      outputDirectory: fixtureRoot.firstOutput,
    }),
    /symlinks are not allowed/
  );
  await assert.rejects(readFile(fixtureRoot.firstOutput), /ENOENT/);
});

test("stops when the package would exceed the active upload limit", async () => {
  const fixtureRoot = await fixture();
  await assert.rejects(
    packagePagesPreview({
      sourceRoot: fixtureRoot.sourceRoot,
      outputDirectory: fixtureRoot.firstOutput,
      maxFiles: 5,
    }),
    /would exceed|browser upload limit/
  );
  await assert.rejects(readFile(fixtureRoot.firstOutput), /ENOENT/);
});

test("refuses to overwrite an existing package or manifest", async () => {
  const fixtureRoot = await fixture();
  await mkdir(fixtureRoot.firstOutput);
  await assert.rejects(
    packagePagesPreview({
      sourceRoot: fixtureRoot.sourceRoot,
      outputDirectory: fixtureRoot.firstOutput,
    }),
    /must not already exist/
  );

  await writeFile(`${fixtureRoot.secondOutput}.manifest.json`, "existing\n");
  await assert.rejects(
    packagePagesPreview({
      sourceRoot: fixtureRoot.sourceRoot,
      outputDirectory: fixtureRoot.secondOutput,
    }),
    /must not already exist/
  );
});

test("package output contains no development or production references", async () => {
  const fixtureRoot = await fixture();
  const manifest = await packagePagesPreview({
    sourceRoot: fixtureRoot.sourceRoot,
    outputDirectory: fixtureRoot.firstOutput,
  });
  const paths = manifest.files.map((entry) => entry.path);

  assert.ok(!paths.some((path) => path.startsWith("tests/")));
  assert.ok(!paths.some((path) => path.startsWith("src/")));
  assert.ok(!paths.some((path) => path.startsWith(".vscode/")));
  assert.ok(!paths.some((path) => path.includes("node_modules")));
  assert.ok(!paths.some((path) => path.endsWith(".jsx")));
  assert.ok(
    paths.some((path) => /portal-dist\/assets\/Rava-.*\.js$/.test(path)),
    "Rava runtime must remain present"
  );
  assert.ok(!JSON.stringify(manifest).includes(PRODUCTION_DATABASE_ID));
  assert.equal(
    JSON.parse(await readFile(`${fixtureRoot.firstOutput}.manifest.json`, "utf8")).packageSha256,
    manifest.packageSha256
  );
});
