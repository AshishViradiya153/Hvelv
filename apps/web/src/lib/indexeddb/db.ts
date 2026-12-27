import type DexieType from "dexie";
import type { EntityTable } from "dexie";

const CLIENT_CACHE_DB_NAME = "hvelv-client-cache";

/** Bump to drop every cached response. The swap is atomic inside IndexedDB's versionchange transaction. */
export const CLIENT_CACHE_SCHEMA_VERSION = 3;

/** Families share the store; eviction is per family, so a busy audit log cannot push the tag catalog out. */
export type CacheFamily =
  | "audit-logs"
  | "audit-viewers"
  | "contact-detail"
  | "document-analytics"
  | "documents-by-ids"
  | "visit-analytics"
  | "visit-user-agent"
  | "catalog-tags"
  | "catalog-presets"
  | "catalog-watermarks";

interface CacheEntry {
  id: string;
  tenant: string;
  principal: string;
  family: CacheFamily;
  etag: string | null;
  /** How long the server said the answer may be reused, in ms. 0 = always ask. */
  maxAgeMs: number;
  storedAt: number;
  data: unknown;
}

/** One tiny row per entry enforces the byte budget without reading payloads. */
interface CacheSizeEntry {
  id: string;
  family: CacheFamily;
  size: number;
  storedAt: number;
}

type CacheTable = EntityTable<CacheEntry, "id">;
type CacheSizeTable = EntityTable<CacheSizeEntry, "id">;
export type CacheDb = DexieType & {
  responses: CacheTable;
  sizes: CacheSizeTable;
};

let cacheDbPromise: Promise<CacheDb> | undefined;

/** Dexie is ~31 KB gzip; keep it off first-load routes so only cache users pay. */
export function getCacheDb(): Promise<CacheDb> {
  if (!cacheDbPromise) {
    cacheDbPromise = (async () => {
      const { default: Dexie } = await import("dexie");
      const db = new Dexie(CLIENT_CACHE_DB_NAME) as CacheDb;
      db.version(CLIENT_CACHE_SCHEMA_VERSION)
        .stores({
          responses: "id, tenant, principal, family, storedAt",
          sizes: "id, family",
        })
        .upgrade(async (tx) => {
          await tx.table("responses").clear();
          await tx.table("sizes").clear();
        });
      return db;
    })().catch((error: unknown) => {
      // A transient open failure must not poison the tab forever.
      cacheDbPromise = undefined;
      throw error;
    });
  }
  return cacheDbPromise;
}
