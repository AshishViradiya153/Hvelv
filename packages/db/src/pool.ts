import pg from "pg";

import { env } from "@hvelv/env";

const { Pool } = pg;

declare global {
  var __pgPool: pg.Pool | undefined;
}

export const poolMax = Math.max(1, Math.min(env.PG_POOL_MAX ?? 5, 20));

if (!globalThis.__pgPool) {
  globalThis.__pgPool = new Pool({
    connectionString: env.DATABASE_URL,
    max: poolMax,
    connectionTimeoutMillis: env.PG_CONNECTION_TIMEOUT_MS ?? 10_000,
    idleTimeoutMillis: env.PG_IDLE_TIMEOUT_MS ?? 30_000,
    options: `-c TimeZone=UTC -c statement_timeout=${env.PG_STATEMENT_TIMEOUT_MS ?? 30_000} -c idle_in_transaction_session_timeout=${env.PG_IDLE_IN_TRANSACTION_TIMEOUT_MS ?? 30_000}`,
  });
}

export const pool = globalThis.__pgPool;

// HMR can re-run this module; keep one handler per pool.
if (pool.listenerCount("error") === 0) {
  pool.on("error", (err) => {
    console.error("[@hvelv/db] unexpected idle client error", err);
  });
}
