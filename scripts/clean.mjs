#!/usr/bin/env node
/** Cross-platform cleanup (`rm -rf` fails on Windows); usage: node scripts/clean.mjs turbopack | modules | packages. */
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** @param {string} path */
function rmDir(path) {
  if (!existsSync(path)) return false;
  rmSync(path, { recursive: true, force: true });
  const rel = path.replace(root + "\\", "").replace(root + "/", "");
  console.log(`removed ${rel}`);
  return true;
}

/** @param {string} startDir @param {string} matchName @param {string[]} results */
function collectDirs(startDir, matchName, results) {
  /** @type {string[]} */
  let entries;
  try {
    entries = readdirSync(startDir);
  } catch {
    return;
  }
  for (const entry of entries) {
    // Never descend into .git
    if (entry === ".git") continue;
    const full = join(startDir, entry);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;
    if (entry === matchName) {
      results.push(full);
      // prune: do not descend into matched dir (mirrors `find -prune`)
      continue;
    }
    // Skip descending into node_modules for dist search (speed + safety)
    if (matchName !== "node_modules" && entry === "node_modules") continue;
    collectDirs(full, matchName, results);
  }
}

const mode = process.argv[2];

if (mode === "turbopack") {
  const target = join(root, "apps/web/.next/dev/cache/turbopack");
  if (!rmDir(target)) console.log("nothing to remove (already clean).");
  console.log("Turbopack dev cache cleared (restart pnpm dev).");
} else if (mode === "modules") {
  /** @type {string[]} */
  const found = [];
  collectDirs(root, "node_modules", found);
  if (found.length === 0) console.log("nothing to remove (already clean).");
  for (const dir of found) rmDir(dir);
  console.log("All node_modules removed.");
} else if (mode === "packages") {
  /** @type {string[]} */
  const found = [];
  collectDirs(join(root, "packages"), "dist", found);
  if (found.length === 0) console.log("nothing to remove (already clean).");
  for (const dir of found) rmDir(dir);
  console.log("Package dist/ cleaned.");
} else if (mode === "dist") {
  // `node scripts/clean.mjs dist packages/ui` - one package's output dir.
  // Only ever removes a directory literally named `dist`.
  const target = process.argv[3];
  if (!target) {
    console.error("Usage: node scripts/clean.mjs dist <package-dir>");
    process.exit(1);
  }
  const dir = join(root, target, "dist");
  const rel = relative(root, dir);
  if (basename(dir) !== "dist" || rel.startsWith("..") || isAbsolute(rel)) {
    console.error(
      `Refusing to remove ${dir}: not a dist directory inside the repo.`,
    );
    process.exit(1);
  }
  if (!rmDir(dir)) {
    console.log("nothing to remove (already clean).");
  }
} else {
  console.error(
    `Unknown clean target: ${mode ?? "(missing)"}. Use: turbopack | modules | packages | dist <package-dir>`,
  );
  process.exit(1);
}
