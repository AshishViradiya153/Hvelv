#!/usr/bin/env node
/** Lint staged JS/TS files with the nearest package's flat config (root config cannot lint the monorepo). */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);

const JS_RE = /\.(js|jsx|ts|tsx|mjs|cjs)$/;

const stagedFiles = args.filter((file) => JS_RE.test(file));
if (stagedFiles.length === 0) process.exit(0);

const root = process.cwd();

/** @param {string} dir */
function isPackageDir(dir) {
  return (
    existsSync(path.join(dir, "eslint.config.js")) &&
    existsSync(path.join(dir, "package.json"))
  );
}

/** @param {string} file */
function findPackageDir(file) {
  let dir = path.dirname(path.resolve(file));
  while (dir.startsWith(root)) {
    if (isPackageDir(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

// Group staged files by their owning package.
/** @type {Map<string, string[]>} */
const byPackage = new Map();
for (const file of stagedFiles) {
  const pkgDir = findPackageDir(file);
  if (!pkgDir) continue; // no config owns this file (e.g. root scripts/)
  let filesForPackage = byPackage.get(pkgDir);
  if (!filesForPackage) {
    filesForPackage = [];
    byPackage.set(pkgDir, filesForPackage);
  }
  filesForPackage.push(path.resolve(file));
}

if (byPackage.size === 0) process.exit(0);

let failed = false;

for (const [pkgDir, files] of byPackage) {
  const relFiles = files.map((f) => path.relative(pkgDir, f));
  try {
    execFileSync(
      "pnpm",
      [
        "exec",
        "eslint",
        ...relFiles,
        "--fix",
        "--max-warnings=0",
        "--no-warn-ignored",
      ],
      {
        cwd: pkgDir,
        stdio: "inherit",
        env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
      },
    );
  } catch {
    failed = true;
  }
}

if (failed) {
  console.error(
    "\n✖ ESLint failed on staged files. Fix the errors above and retry.",
  );
  process.exit(1);
}

console.log("✓ ESLint passed on staged files");
