import { sql, type SQL } from "drizzle-orm";
import { boolean, text, timestamp, type PgColumn } from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";

/** UUIDv7: time-ordered, index-friendly. */
export const createId = (at?: Date): string =>
  uuidv7(at ? { msecs: at.getTime() } : undefined);

/** NULL as the nil UUID, so root rows stay unique. */
export function nilUuidIfNull(column: PgColumn): SQL {
  return sql`coalesce(${column}, '00000000-0000-0000-0000-000000000000'::uuid)`;
}

export function utcTimestamp() {
  return timestamp({ precision: 3, withTimezone: true, mode: "date" });
}

export function targetColumns() {
  return {
    bucket: text().notNull(),
    region: text().notNull(),
    provider: text().notNull(),
    endpoint: text(),
    credentialId: text(),
    keyPrefix: text(),
    forcePathStyle: boolean(),
  };
}
