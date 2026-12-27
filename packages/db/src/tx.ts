import type { DB } from "./drizzle.js";

export type TxClient = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DbOrTx = DB | TxClient;
