import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const generatedDir = join(packageRoot, "src", "generated");

async function snapshot(dir) {
  const files = new Map();
  const dirs = new Set();
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        dirs.add(relative(dir, path));
        await visit(path);
      } else files.set(relative(dir, path), await readFile(path, "utf8"));
    }
  }
  await visit(dir);
  return { files, dirs };
}

async function restore(snapshotBefore, snapshotAfter) {
  for (const name of snapshotAfter.dirs) {
    if (!snapshotBefore.dirs.has(name))
      await rm(join(generatedDir, name), { recursive: true, force: true });
  }
  for (const name of snapshotAfter.files.keys()) {
    if (!snapshotBefore.files.has(name))
      await rm(join(generatedDir, name), { force: true });
  }
  for (const [name, content] of snapshotBefore.files) {
    const path = join(generatedDir, name);
    if (snapshotAfter.files.get(name) === content) continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, "utf8");
  }
}

const before = await snapshot(generatedDir);
let after;
let error;
try {
  execFileSync("node", ["scripts/generate.mjs"], {
    cwd: packageRoot,
    stdio: "pipe",
  });
  execFileSync(
    "pnpm",
    ["-w", "exec", "prettier", "--write", "packages/sdk/src/generated"],
    { cwd: packageRoot, stdio: "pipe" },
  );
  after = await snapshot(generatedDir);
} catch (caught) {
  error = caught;
  after = await snapshot(generatedDir);
}

if (error) {
  await restore(before, after);
  throw error;
}

const stale = new Set();
for (const [name, content] of before.files) {
  if (after.files.get(name) !== content) stale.add(name);
}
for (const name of after.files.keys()) {
  if (!before.files.has(name)) stale.add(name);
}

if (stale.size > 0) {
  // Restore so a failing check does not silently rewrite the working tree.
  await restore(before, after);
  console.error("Generated SDK code is out of sync with openapi.json:");
  for (const name of [...stale].sort()) console.error(`  ${name}`);
  process.exit(1);
}

console.log("Generated SDK code matches openapi.json.");
