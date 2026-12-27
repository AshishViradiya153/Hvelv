import { drizzle } from "drizzle-orm/node-postgres";

import { env } from "@hvelv/env";

import { relations } from "../drizzle/schema/relations-v2.js";
import { runWithAfterCommit } from "./afterCommit.js";
import { pool } from "./pool.js";

/** afterCommit-aware transactions bound to the shared pool. */
function makeDrizzle() {
  const logger = env.DRIZZLE_LOG === true;
  const base = drizzle({ client: pool, relations, logger });
  const runTx = base.transaction.bind(base);
  const transaction = ((callback, config) =>
    runWithAfterCommit(() =>
      runTx(callback, config),
    )) as typeof base.transaction;
  return Object.defineProperty(base, "transaction", {
    value: transaction,
    writable: true,
    configurable: true,
  });
}

export const db = makeDrizzle();

export type DB = typeof db;
