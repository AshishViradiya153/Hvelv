#!/usr/bin/env node
/** Apply the committed migrations, skipping folders already recorded in the ledger. */
import "./lib/loadEnv.mjs";

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

import { folderMillis } from "./lib/migrationFolders.mjs";
import {
  ADVISORY_LOCK_KEY,
  decideMigration,
  duplicateMigrationHashes,
} from "./lib/migrationPlan.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "../drizzle/migrations");
const migrationsSchema = "drizzle";
const migrationsTable = "__drizzle_migrations";

// Advisory locks and DDL need a direct connection.
const url =
  process.env["DIRECT_URL"]?.["trim"]() ||
  process.env["DATABASE_URL"]?.["trim"]();
if (!url) {
  console.error("DIRECT_URL or DATABASE_URL is required");
  process.exit(1);
}

const migrations = readdirSync(migrationsDir)
  .filter((name) => statSync(join(migrationsDir, name)).isDirectory())
  .map((name) => ({
    name,
    path: join(migrationsDir, name, "migration.sql"),
  }))
  .filter((it) => existsSync(it.path))
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((it) => {
    const sql = readFileSync(it.path, "utf8");
    return {
      ...it,
      sql,
      hash: createHash("sha256").update(sql).digest("hex"),
      createdAt: folderMillis(it.name),
    };
  });

// Fail before touching the DB: two folders with identical SQL make the
// ledger/smoke contract impossible to satisfy.
const duplicates = duplicateMigrationHashes(migrations);
if (duplicates.length > 0) {
  console.error(
    `Duplicate migration SQL (would be silently skipped):\n- ${duplicates
      .map((d) => `${d.names.join(", ")} (${d.hash})`)
      .join("\n- ")}`,
  );
  process.exit(1);
}

// Session advisory locks require a direct (unpooled) connection.
if (/-pooler\./i.test(url)) {
  console.error(
    "DIRECT_URL must be an unpooled Postgres connection (not a -pooler endpoint).",
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  await client.query("SET statement_timeout = 0");
  await client.query("SET lock_timeout = '10s'");
  await client.query("SELECT pg_advisory_lock($1)", [ADVISORY_LOCK_KEY]);
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${migrationsSchema}"`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "${migrationsSchema}"."${migrationsTable}" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint,
        name text,
        applied_at timestamp with time zone DEFAULT now()
      )
    `);
    const { rows: applied } = await client.query(
      `SELECT hash, name FROM "${migrationsSchema}"."${migrationsTable}"`,
    );
    const appliedHashes = new Set(applied.map((r) => r.hash));
    const appliedHashByName = new Map(applied.map((r) => [r.name, r.hash]));

    for (const migration of migrations) {
      const decision = decideMigration({
        name: migration.name,
        hash: migration.hash,
        appliedHashByName,
        appliedHashes,
      });
      if (decision === "mismatch") {
        console.error(
          `✗ ${migration.name} was edited after it was applied (checksum mismatch). Reset the database or add a new migration.`,
        );
        process.exitCode = 1;
        break;
      }
      if (decision === "skip") {
        console.log(`… skipped ${migration.name} (already applied)`);
        continue;
      }

      console.log(`→ applying ${migration.name}`);
      // CONCURRENTLY needs autocommit; drop an invalid index on failure so retries work.
      const concurrent = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY/i.test(
        migration.sql,
      );
      try {
        if (!concurrent) {
          await client.query("BEGIN");
          if (migration.sql.trim()) await client.query(migration.sql);
        } else {
          const statements = migration.sql
            .split("--> statement-breakpoint")
            .map((statement) => statement.trim())
            .filter(Boolean);
          for (const statement of statements) {
            try {
              await client.query(statement);
            } catch (error) {
              const indexMatch = statement.match(
                /CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\s+(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"/i,
              );
              if (indexMatch) {
                await client.query(`DROP INDEX IF EXISTS "${indexMatch[1]}"`);
              }
              throw error;
            }
          }
        }
        await client.query(
          `INSERT INTO "${migrationsSchema}"."${migrationsTable}" (hash, created_at, name)
         VALUES ($1, $2, $3)`,
          [migration.hash, migration.createdAt, migration.name],
        );
        appliedHashes.add(migration.hash);
        appliedHashByName.set(migration.name, migration.hash);
        if (!concurrent) await client.query("COMMIT");
      } catch (error) {
        if (!concurrent) await client.query("ROLLBACK");
        console.error(
          `✗ failed ${migration.name}: ${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
        break;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [ADVISORY_LOCK_KEY]);
  }
} finally {
  await client.end();
}
