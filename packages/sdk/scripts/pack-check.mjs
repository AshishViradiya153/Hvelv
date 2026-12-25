import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(
  readFileSync(join(packageRoot, "package.json"), "utf8"),
);
execFileSync("pnpm", ["run", "build"], {
  cwd: packageRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
});
const output = execFileSync(
  "npm",
  ["pack", "--dry-run", "--json", "--ignore-scripts"],
  {
    cwd: packageRoot,
    encoding: "utf8",
    shell: process.platform === "win32",
  },
);
const [info] = JSON.parse(output);
const files = new Set((info.files ?? []).map((file) => file.path));
const required = [
  ...packageJson.files.filter((/** @type {string} */ file) => file !== "dist"),
  packageJson.main.replace(/^\.\//, ""),
  packageJson.types.replace(/^\.\//, ""),
  "dist/generated/schema.d.ts",
];
const missing = required.filter((file) => !files.has(file));
if (missing.length > 0) {
  console.error(`Package is missing: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`Package contents verified (${files.size} files).`);
