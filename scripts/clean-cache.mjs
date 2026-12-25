#!/usr/bin/env node
/** Cross-platform cache cleanup; run with `pnpm clean:cache`. */
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const targets = [
  join(root, ".turbo"),
  join(root, "apps/web/.next"),
  join(root, "apps/web/.trigger"),
];

/** @param {string} path */
function rmDir(path) {
  if (!existsSync(path)) return;
  rmSync(path, { recursive: true, force: true });
  console.log(
    `removed ${path.replace(root + "\\", "").replace(root + "/", "")}`,
  );
}

for (const target of targets) rmDir(target);

console.log("Cache cleaned.");
