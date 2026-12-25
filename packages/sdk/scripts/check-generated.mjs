import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const tracked = execFileSync("git", ["ls-files", "--", "src/generated"], {
  cwd: packageRoot,
  encoding: "utf8",
}).trim();

if (!tracked) {
  console.log("Generated files are not tracked yet; skipping drift check.");
  process.exit(0);
}

const status = execFileSync(
  "git",
  ["status", "--porcelain", "--", "src/generated"],
  { cwd: packageRoot, encoding: "utf8" },
);

if (status.trim()) {
  console.error(status.trim());
  console.error("Generated SDK code is out of sync with openapi.json.");
  process.exit(1);
}
