/** Load env for the database CLI scripts.
 *
 * dotenv never overwrites variables already in process.env, so precedence is:
 *   1. shell / CI environment
 *   2. packages/db/.env (CLI-specific overrides)
 *   3. apps/web/.env.local, apps/web/.env (app's local DATABASE_URL)
 *
 * This lets a fresh clone work with a single `apps/web/.env.local` while still
 * allowing a dedicated `packages/db/.env` for direct/Neon migration URLs.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");

for (const file of [
  "packages/db/.env",
  "apps/web/.env.local",
  "apps/web/.env",
]) {
  const path = join(root, file);
  if (existsSync(path)) config({ path });
}
