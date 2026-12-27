"use client";

import { getCacheDb } from "./db";
import { invalidateCacheWrites } from "./scope";

export type PurgeOutcome = "purged" | "blocked" | "unavailable";

const PURGE_CHANNEL = "hvelv-client-cache-purge";

export async function purgeClientCache(): Promise<PurgeOutcome> {
  invalidateCacheWrites();

  if (typeof indexedDB === "undefined") return "unavailable";

  try {
    const db = await getCacheDb();
    await db.transaction("rw", db.responses, db.sizes, async () => {
      await db.responses.clear();
      await db.sizes.clear();
    });
    broadcastPurge();
    return "purged";
  } catch {
    return "blocked";
  }
}

function broadcastPurge(): void {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(PURGE_CHANNEL);
    channel.postMessage("purge");
    channel.close();
  } catch {
    // A dropped broadcast only leaves a peer tab with stale in-memory state.
  }
}
