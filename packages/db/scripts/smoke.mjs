import "./lib/loadEnv.mjs";

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

import { duplicateMigrationHashes } from "./lib/migrationPlan.mjs";
import { checkNonIntrospectableEffects } from "./lib/nonIntrospectableChecks.mjs";

const migrationsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../drizzle/migrations",
);
const committedMigrations = readdirSync(migrationsDir).filter(
  (name) =>
    statSync(join(migrationsDir, name)).isDirectory() &&
    existsSync(join(migrationsDir, name, "migration.sql")),
);
const expectedLedger = new Map(
  committedMigrations.map((name) => [
    name,
    createHash("sha256")
      .update(readFileSync(join(migrationsDir, name, "migration.sql"), "utf8"))
      .digest("hex"),
  ]),
);

// Fail before touching the database: a duplicate SQL hash is silently skipped
// by the migrator but can never produce a ledger row for both committed names.
const duplicateHashes = duplicateMigrationHashes(
  [...expectedLedger].map(([name, hash]) => ({ name, hash })),
);
if (duplicateHashes.length > 0) {
  for (const { hash, names } of duplicateHashes) {
    console.error(
      `Duplicate migration SQL (sha256 ${hash}): ${names.join(" and ")}. Delete one folder or give its SQL a distinct hash.`,
    );
  }
  process.exit(1);
}

const url = process.env["DIRECT_URL"]?.["trim"]() || process.env["DATABASE_URL"]?.["trim"]();
if (!url) {
  console.error("DIRECT_URL or DATABASE_URL is required");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

/** @type {string[]} */
const failures = [];
/** @type {(label: string, sql: string, predicate: (rows: any[]) => boolean) => Promise<void>} */
const check = async (label, sql, predicate) => {
  try {
    const { rows } = await client.query(sql);
    const ok = predicate(rows);
    if (!ok) failures.push(`${label}: ${JSON.stringify(rows)}`);
  } catch (error) {
    failures.push(
      `${label}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

try {
  for (const failure of await checkNonIntrospectableEffects(client)) {
    failures.push(failure);
  }

  await check(
    "every committed migration is in the ledger",
    `select name, hash from drizzle.__drizzle_migrations`,
    (rows) => {
      const actual = new Map(rows.map((row) => [row.name, row.hash]));
      return [...expectedLedger].every(
        ([name, hash]) => actual.get(name) === hash,
      );
    },
  );
} finally {
  await client.end();
}

if (failures.length > 0) {
  console.error("Migration smoke failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log("Migration smoke passed.");
