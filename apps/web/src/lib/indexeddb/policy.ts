"use client";

import { getCacheDb, type CacheFamily } from "./db";

/** Long enough for next morning, short enough that personal data does not linger on shared machines. */
export const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Per-family byte budget: size is a privacy property, and a busy data room must not starve the catalog. */
const CACHE_BYTE_BUDGET: Record<CacheFamily, number> = {
  "audit-logs": 4 * 1024 * 1024,
  "audit-viewers": 4 * 1024 * 1024,
  "contact-detail": 2 * 1024 * 1024,
  "document-analytics": 4 * 1024 * 1024,
  "documents-by-ids": 2 * 1024 * 1024,
  "visit-analytics": 4 * 1024 * 1024,
  "visit-user-agent": 1024 * 1024,
  "catalog-tags": 1024 * 1024,
  "catalog-presets": 1024 * 1024,
  "catalog-watermarks": 1024 * 1024,
};

/** Per-family entry ceilings: a byte budget alone does not bound entry count. */
const CACHE_MAX_ENTRIES: Record<CacheFamily, number> = {
  "audit-logs": 60,
  "audit-viewers": 40,
  "contact-detail": 60,
  "document-analytics": 60,
  "documents-by-ids": 20,
  "visit-analytics": 60,
  "visit-user-agent": 40,
  "catalog-tags": 20,
  "catalog-presets": 20,
  "catalog-watermarks": 20,
};

/** One oversized response must not be able to consume a whole family budget. */
const CACHE_MAX_ENTRY_BYTES = 2 * 1024 * 1024;

export function maxEntryBytes(family: CacheFamily): number {
  return Math.min(CACHE_MAX_ENTRY_BYTES, CACHE_BYTE_BUDGET[family]);
}

/** The age sweep is an index range scan, so it runs on a timer, not per write. */
const AGE_SWEEP_INTERVAL_MS = 60_000;

let lastAgeSweep = 0;

export function serializedSize(data: unknown): number {
  if (data === undefined) return 0;
  try {
    const json = JSON.stringify(data);
    return new TextEncoder().encode(json).byteLength;
  } catch {
    // Not serializable, so not storable either.
    return Number.MAX_SAFE_INTEGER;
  }
}

async function sweepExpired(): Promise<void> {
  const now = Date.now();
  if (now - lastAgeSweep < AGE_SWEEP_INTERVAL_MS) return;

  let succeeded = false;
  try {
    const db = await getCacheDb();
    const ids = await db.responses
      .where("storedAt")
      .below(now - CACHE_MAX_AGE_MS)
      .primaryKeys();
    if (ids.length > 0) {
      await db.transaction("rw", db.responses, db.sizes, async () => {
        await db.responses.bulkDelete(ids);
        await db.sizes.bulkDelete(ids);
      });
    }
    succeeded = true;
  } catch {
    // A failed sweep just means the next one tries again.
  }
  if (succeeded) lastAgeSweep = now;
}

/** Eviction is opportunistic: a full/unavailable store must never fail a read with an answer. */
export async function evictIfNeeded(family: CacheFamily): Promise<void> {
  try {
    await sweepExpired();

    const db = await getCacheDb();
    const rows = await db.sizes.where("family").equals(family).toArray();
    if (rows.length === 0) return;

    let bytes = 0;
    for (const row of rows) bytes += row.size;

    const overflowEntries = rows.length - CACHE_MAX_ENTRIES[family];
    const byteBudget = CACHE_BYTE_BUDGET[family];
    if (overflowEntries <= 0 && bytes <= byteBudget) return;

    // Oldest first: the least recently written answer is the cheapest to lose.
    const ordered = rows.toSorted((a, b) => a.storedAt - b.storedAt);
    const doomed: string[] = [];
    let remaining = bytes;
    for (const row of ordered) {
      const overCount = doomed.length < overflowEntries;
      const overBytes = remaining > byteBudget;
      if (!overCount && !overBytes) break;
      doomed.push(row.id);
      remaining -= row.size;
    }
    if (doomed.length === 0) return;

    await db.transaction("rw", db.responses, db.sizes, async () => {
      await db.responses.bulkDelete(doomed);
      await db.sizes.bulkDelete(doomed);
    });
  } catch {
    // A full or unavailable store must not fail a read that has its answer.
  }
}
