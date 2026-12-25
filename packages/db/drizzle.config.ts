import "./scripts/lib/loadEnv.mjs";

import { defineConfig } from "drizzle-kit";

// DDL needs the direct (unpooled) URL.
const databaseUrl =
  process.env["DIRECT_URL"]?.["trim"]() ||
  process.env["DATABASE_URL"]?.["trim"]();
if (!databaseUrl) {
  throw new Error(
    "DIRECT_URL or DATABASE_URL is required for drizzle-kit (check .env / dotenv).",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./drizzle/schema/index.ts",
  out: "./drizzle/migrations",
  dbCredentials: { url: databaseUrl },
  schemaFilter: ["public"],
  migrations: {
    schema: "drizzle",
    table: "__drizzle_migrations",
  },
  introspect: { casing: "preserve" },
});
