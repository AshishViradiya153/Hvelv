// Enforces the first-line Enterprise marker contract from LICENSE.
// A misplaced marker is a violation; license module files must all be marked.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([
  ".git",
  ".next",
  ".turbo",
  ".vercel",
  "node_modules",
  "dist",
  "locales",
  "pdfjs",
  "sheets-wasm",
]);

// Split so this checker's own source never contains the marker.
const TAG = "@license " + "Enterprise";
const JS_MARKER = `/* ${TAG} */`;
const HASH_MARKER = `# ${TAG}`;

/** @type {Record<string, string>} */
const MARKER_BY_EXT = {
  ".ts": JS_MARKER,
  ".tsx": JS_MARKER,
  ".js": JS_MARKER,
  ".jsx": JS_MARKER,
  ".mjs": JS_MARKER,
  ".cjs": JS_MARKER,
  ".mts": JS_MARKER,
  ".cts": JS_MARKER,
  ".pipe": HASH_MARKER,
  ".datasource": HASH_MARKER,
};

const LICENSE_MODULE_DIR = relative(
  ROOT,
  join(ROOT, "apps/web/src/features/billing/server/license"),
);

/** @type {string[]} */
const violations = [];
let checked = 0;

/** @param {string} dir */
function visit(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) visit(path);
      continue;
    }
    if (!stat.isFile()) continue;
    const ext = extname(entry);
    if (!(ext in MARKER_BY_EXT)) continue;

    const rel = relative(ROOT, path);
    const inLicenseModule = rel.startsWith(LICENSE_MODULE_DIR + "/");
    const content = readFileSync(path, "utf8");
    if (!content.includes(TAG) && !inLicenseModule) continue;
    checked += 1;

    const firstLine = content.split(/\r?\n/, 1)[0] ?? "";
    const expected = MARKER_BY_EXT[ext];
    if (firstLine !== expected) {
      violations.push(
        inLicenseModule
          ? `${rel}: license module files must start with "${expected}"`
          : `${rel}: first line must be exactly "${expected}", got "${firstLine}"`,
      );
    }
  }
}

visit(ROOT);

if (violations.length > 0) {
  console.error(
    `Enterprise license header check failed (${violations.length} violation(s)):`,
  );
  for (const violation of violations) console.error(`  - ${violation}`);
  process.exitCode = 1;
} else {
  console.log(`Verified ${checked} Enterprise license headers.`);
}
