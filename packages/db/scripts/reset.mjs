#!/usr/bin/env node
/** Dev-only: drop app schemas, re-apply the baseline, run smoke. Requires `--yes`. */
import "./lib/loadEnv.mjs";

import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const url = process.env["DIRECT_URL"]?.["trim"]() || process.env["DATABASE_URL"]?.["trim"]();

if (!url) {
  console.error("DIRECT_URL or DATABASE_URL is required");
  process.exit(1);
}

if (!process.argv.includes("--yes")) {
  const { hostname } = new URL(url);
  console.error(
    `This will DROP the public and drizzle schemas on ${hostname} and re-apply the baseline.`,
  );
  console.error("Re-run with --yes to confirm.");
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to reset a production database.");
  process.exit(1);
}

// Localhost-only: a staging URL with NODE_ENV unset must never pass.
const { hostname, pathname } = new URL(url);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const bareHostname = hostname.replace(/^\[|\]$/g, "");
const dbName = pathname.replace(/^\//, "");
if (!LOCAL_HOSTS.has(bareHostname)) {
  console.error(
    `Refusing to reset non-local database ${hostname}/${dbName}. ` +
      "Point DIRECT_URL at a local dev/test database.",
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  // Drop can block on an open dev server; this is the explicit reset path.
  await client.query(
    `select pg_terminate_backend(pid) from pg_stat_activity
     where datname = current_database() and pid <> pg_backend_pid()`,
  );
  await client.query('DROP SCHEMA IF EXISTS "public" CASCADE');
  await client.query('DROP SCHEMA IF EXISTS "drizzle" CASCADE');
  await client.query('CREATE SCHEMA "public"');
} finally {
  await client.end();
}

const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
execFileSync(process.execPath, [join(__dirname, "migrate.mjs")], {
  stdio: "inherit",
  env,
});
execFileSync(process.execPath, [join(__dirname, "smoke.mjs")], {
  stdio: "inherit",
  env,
});

console.log("✓ Database reset to the committed baseline.");
