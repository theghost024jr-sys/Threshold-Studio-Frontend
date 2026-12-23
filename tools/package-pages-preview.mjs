import { createHash } from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const PREVIEW_PROJECT = "threshold-studio-frontend-preview";
export const PREVIEW_DATABASE_ID = "62123312-fa1a-421e-9831-1b1b852438be";
export const PRODUCTION_DATABASE_ID = "94058c71-1d98-4f0c-8db7-e61fb1ddd9bd";
export const MAX_BROWSER_UPLOAD_FILES = 1000;
export const EXCLUDED_WEBSITE_DIRECTORIES = [".vscode", "portal", "src", "tests"];

const PORTAL_FALLBACK_ROUTES = ["cave-corridor", "cave-corridor-prototype"];
const REQUIRED_RUNTIME_PATHS = [
  "_worker.js",
  "index.html",
  "portal-dist/index.html",
  "portal-dist/portal-shell.txt",
  "portal-dist/build-marker.json",
];

function sha256(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

function isWithin(path, root) {
  const fromRoot = relative(root, path);
  return fromRoot === "" || (!fromRoot.startsWith(`..${sep}`) && fromRoot !== "..");
}

async function pathExists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function assertMissing(path, label) {
  if (await pathExists(path)) {
    throw new Error(`${label} must not already exist: ${path}`);
  }
}

async function listFiles(directory) {
  const files = [];

  async function visit(current) {
    const entries = await readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const sourcePath = resolve(current, entry.name);
      const sourceStat = await lstat(sourcePath);
      if (sourceStat.isSymbolicLink()) {
        throw new Error(`Package source symlinks are not allowed: ${sourcePath}`);
      }
      if (sourceStat.isDirectory()) {
        await visit(sourcePath);
      } else if (sourceStat.isFile()) {
        files.push(sourcePath);
      } else {
        throw new Error(`Unsupported package source entry: ${sourcePath}`);
      }
    }
  }

  await visit(directory);
  return files.sort((left, right) =>
    relative(directory, left).localeCompare(relative(directory, right))
  );
}

async function copyDirectory(source, destination) {
  await mkdir(destination, { recursive: true });
  const entries = await readdir(source, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of entries) {
    const sourcePath = resolve(source, entry.name);
    const destinationPath = resolve(destination, entry.name);
    const sourceStat = await lstat(sourcePath);
    if (sourceStat.isSymbolicLink()) {
      throw new Error(`Package source symlinks are not allowed: ${sourcePath}`);
    }
    if (sourceStat.isDirectory()) {
      await copyDirectory(sourcePath, destinationPath);
    } else if (sourceStat.isFile()) {
      await copyFile(sourcePath, destinationPath);
    } else {
      throw new Error(`Unsupported package source entry: ${sourcePath}`);
    }
  }
}

function validatePreviewConfig(contents) {
  if (contents.includes(PRODUCTION_DATABASE_ID)) {
    throw new Error("Wrangler preview config contains the production D1 UUID.");
  }
  if (!new RegExp(`^name = "${PREVIEW_PROJECT}"$`, "m").test(contents)) {
    throw new Error(`Wrangler preview config must name ${PREVIEW_PROJECT}.`);
  }
  if (!new RegExp(`^database_id = "${PREVIEW_DATABASE_ID}"$`, "m").test(contents)) {
    throw new Error("Wrangler preview config does not contain the isolated preview D1 UUID.");
  }
  const databaseIds = [...contents.matchAll(/^database_id = "([^"]+)"$/gm)].map(
    (match) => match[1]
  );
  if (databaseIds.length !== 1) {
    throw new Error("Wrangler preview config must declare exactly one D1 database.");
  }
}

async function validateRequiredFiles(packageRoot) {
  for (const path of REQUIRED_RUNTIME_PATHS) {
    if (!await pathExists(resolve(packageRoot, path))) {
      throw new Error(`Required runtime file is missing from package: ${path}`);
    }
  }
  const files = await listFiles(packageRoot);
  if (!files.some((file) => /portal-dist[/\\]assets[/\\]Rava-[^/\\]+\.js$/.test(file))) {
    throw new Error("The existing Rava runtime bundle is missing from the package.");
  }
  return files;
}

async function verifyRetainedIntegrity({ packageRoot, sourceRoot, files }) {
  for (const packagePath of files) {
    const relativePath = relative(packageRoot, packagePath).replaceAll(sep, "/");
    let sourcePath;
    if (relativePath === "_worker.js") {
      sourcePath = resolve(sourceRoot, "worker.js");
    } else if (PORTAL_FALLBACK_ROUTES.some((route) => relativePath === `portal/${route}`)) {
      sourcePath = resolve(sourceRoot, "website", "portal-dist", "portal-shell.txt");
    } else {
      sourcePath = resolve(sourceRoot, "website", relativePath);
    }
    const [sourceContents, packageContents] = await Promise.all([
      readFile(sourcePath),
      readFile(packagePath),
    ]);
    if (!sourceContents.equals(packageContents)) {
      throw new Error(`Retained runtime file differs from its source: ${relativePath}`);
    }
  }
}

async function buildPackageManifest({ packageRoot, files, maxFiles }) {
  const entries = [];
  for (const packagePath of files) {
    const relativePath = relative(packageRoot, packagePath).replaceAll(sep, "/");
    const contents = await readFile(packagePath);
    if (contents.includes(Buffer.from(PRODUCTION_DATABASE_ID))) {
      throw new Error(`Production D1 UUID leaked into packaged file: ${relativePath}`);
    }
    entries.push({
      path: relativePath,
      bytes: (await stat(packagePath)).size,
      sha256: sha256(contents),
    });
  }

  const hash = createHash("sha256");
  for (const entry of entries) {
    hash.update(entry.path);
    hash.update("\0");
    hash.update(entry.sha256);
    hash.update("\n");
  }

  return {
    schema: "threshold-pages-preview-package/v1",
    project: PREVIEW_PROJECT,
    databaseId: PREVIEW_DATABASE_ID,
    maxFiles,
    fileCount: entries.length,
    packageSha256: hash.digest("hex"),
    excludedWebsiteDirectories: EXCLUDED_WEBSITE_DIRECTORIES,
    portalFallbackRoutes: PORTAL_FALLBACK_ROUTES,
    workerSha256: entries.find((entry) => entry.path === "_worker.js")?.sha256,
    files: entries,
  };
}

async function verifyPackage({ packageRoot, files, maxFiles }) {
  if (files.length > maxFiles) {
    throw new Error(
      `Package has ${files.length} files, exceeding the browser upload limit of ${maxFiles}.`
    );
  }
  for (const directory of EXCLUDED_WEBSITE_DIRECTORIES.filter((item) => item !== "portal")) {
    if (await pathExists(resolve(packageRoot, directory))) {
      throw new Error(`Excluded development directory entered package: ${directory}`);
    }
  }
  const portalEntries = (await readdir(resolve(packageRoot, "portal")))
    .map((entry) => entry.name ?? entry)
    .sort();
  assertPortalFallbacks(portalEntries);
  if (files.some((file) => file.split(sep).includes("node_modules"))) {
    throw new Error("node_modules entered the package.");
  }
}

function assertPortalFallbacks(entries) {
  const expected = [...PORTAL_FALLBACK_ROUTES].sort();
  if (entries.length !== expected.length || entries.some((entry, index) => entry !== expected[index])) {
    throw new Error("Packaged Portal directory contains source or unexpected routes.");
  }
}

export async function packagePagesPreview({
  sourceRoot,
  outputDirectory,
  manifestPath = `${outputDirectory}.manifest.json`,
  previewConfigPath = resolve(sourceRoot, "wrangler.preview.toml"),
  maxFiles = MAX_BROWSER_UPLOAD_FILES,
}) {
  if (!isAbsolute(sourceRoot) || !isAbsolute(outputDirectory) || !isAbsolute(manifestPath)) {
    throw new Error("sourceRoot, outputDirectory, and manifestPath must be absolute paths.");
  }
  if (isWithin(outputDirectory, sourceRoot) || outputDirectory === sourceRoot) {
    throw new Error("Package output must be outside the source repository.");
  }
  if (isWithin(manifestPath, sourceRoot) || manifestPath === sourceRoot) {
    throw new Error("Package manifest must be outside the source repository.");
  }
  if (!Number.isInteger(maxFiles) || maxFiles <= 0) {
    throw new Error("maxFiles must be a positive integer.");
  }
  await assertMissing(outputDirectory, "Package output");
  await assertMissing(manifestPath, "Package manifest");

  const websiteRoot = resolve(sourceRoot, "website");
  const workerSource = resolve(sourceRoot, "worker.js");
  const previewConfig = await readFile(previewConfigPath, "utf8");
  validatePreviewConfig(previewConfig);

  const outputParent = dirname(outputDirectory);
  if (!await pathExists(outputParent)) {
    await mkdir(outputParent, { recursive: true });
  }
  const temporaryDirectory = await mkdtemp(resolve(outputParent, ".threshold-preview-package-"));
  let published = false;

  try {
    const entries = await readdir(websiteRoot, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (EXCLUDED_WEBSITE_DIRECTORIES.includes(entry.name)) continue;
      const sourcePath = resolve(websiteRoot, entry.name);
      const destinationPath = resolve(temporaryDirectory, entry.name);
      const sourceStat = await lstat(sourcePath);
      if (sourceStat.isSymbolicLink()) {
        throw new Error(`Package source symlinks are not allowed: ${sourcePath}`);
      }
      if (sourceStat.isDirectory()) {
        await copyDirectory(sourcePath, destinationPath);
      } else if (sourceStat.isFile()) {
        await copyFile(sourcePath, destinationPath);
      }
    }

    const packagePortal = resolve(temporaryDirectory, "portal");
    await mkdir(packagePortal, { recursive: true });
    const shell = await readFile(resolve(websiteRoot, "portal-dist", "portal-shell.txt"));
    for (const route of PORTAL_FALLBACK_ROUTES) {
      await writeFile(resolve(packagePortal, route), shell);
    }
    await copyFile(workerSource, resolve(temporaryDirectory, "_worker.js"));

    const files = await validateRequiredFiles(temporaryDirectory);
    await verifyPackage({ packageRoot: temporaryDirectory, files, maxFiles });
    await verifyRetainedIntegrity({
      packageRoot: temporaryDirectory,
      sourceRoot,
      files,
    });
    const manifest = await buildPackageManifest({
      packageRoot: temporaryDirectory,
      files,
      maxFiles,
    });
    const manifestContents = `${JSON.stringify(manifest, null, 2)}\n`;

    await rename(temporaryDirectory, outputDirectory);
    published = true;
    try {
      await writeFile(manifestPath, manifestContents, { flag: "wx" });
    } catch (error) {
      await rm(outputDirectory, { recursive: true, force: true });
      published = false;
      throw error;
    }
    return manifest;
  } finally {
    if (!published && await pathExists(temporaryDirectory)) {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }
}

function parseArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--output") {
      options.output = args[++index];
    } else if (argument === "--manifest") {
      options.manifest = args[++index];
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  if (!options.output) throw new Error("Usage: package-pages-preview --output <directory> [--manifest <path>]");
  return {
    outputDirectory: resolve(options.output),
    manifestPath: options.manifest ? resolve(options.manifest) : `${resolve(options.output)}.manifest.json`,
  };
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  const sourceRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
  try {
    const options = parseArguments(process.argv.slice(2));
    const manifest = await packagePagesPreview({ sourceRoot, ...options });
    console.log(`Preview package ready: ${options.outputDirectory}`);
    console.log(`Manifest: ${options.manifestPath}`);
    console.log(`Files: ${manifest.fileCount}`);
    console.log(`Package SHA-256: ${manifest.packageSha256}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
