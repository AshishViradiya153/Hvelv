import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { DOWNLOAD_TTL_SECONDS } from "@hvelv/shared/lib/downloadTtl";

import { createId, targetColumns, utcTimestamp } from "./_shared.js";
import { BulkDownloadArchiveStatus } from "./enums.js";
import { Organization } from "./organization.js";

/** Effective artifact expiry (artifact, access, else TTL from creation). The
 *  fallback is UTC-normalised: `timestamptz + interval` is STABLE, not legal in
 *  an index. Query and index must share this builder or the planner can't match. */
export function effectiveDownloadExpiry(columns: {
  artifactExpiresAt: AnyPgColumn;
  accessExpiresAt: AnyPgColumn;
  createdAt: AnyPgColumn;
}): SQL<Date> {
  return sql<Date>`coalesce(
    ${columns.artifactExpiresAt},
    ${columns.accessExpiresAt},
    ((${columns.createdAt} AT TIME ZONE 'UTC') + make_interval(secs => ${sql.raw(String(DOWNLOAD_TTL_SECONDS))})) AT TIME ZONE 'UTC'
  )`;
}

export const BulkDownloadArchive = pgTable(
  "BulkDownloadArchive",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),

    status: BulkDownloadArchiveStatus().notNull(),
    requesterType: text().$type<"USER" | "VIEWER">(),
    requestedBy: text(),
    linkId: uuid(),
    viewId: uuid(),
    dataroomId: uuid(),
    // LIBRARY_FOLDER | DATAROOM_FOLDER | DATAROOM | SINGLE (+ LINK_* via linkId)
    scopeType: text(),
    scopeId: uuid(),
    exportTitle: text(),
    zipFileName: text(),
    // Immutable export manifest.
    manifestJson: jsonb().$type<{
      items: {
        documentId: string;
        versionId: string;
        versionNumber?: number;
        sourceNodeId?: string | null;
        relativePath: string;
      }[];
      directories?: string[] | undefined;
    }>(),
    manifestHash: text(),
    dedupeKey: text(),
    watermarkJson: jsonb(),
    failureCode: text(),
    errorMessage: text(),
    cancelRequestedAt: utcTimestamp(),

    zipKey: text(),
    ...targetColumns(),
    fileCount: integer(),
    artifactExpiresAt: utcTimestamp(),

    accessExpiresAt: utcTimestamp(),
    revokedAt: utcTimestamp(),

    emailTo: text(),
    emailOptIn: boolean().default(true),
    /** Set only after the notification was accepted; gates task retries. */
    readyNotifiedAt: utcTimestamp(),
    failureNotifiedAt: utcTimestamp(),
    downloadCount: integer().default(0),
    lastDownloadedAt: utcTimestamp(),

    runId: text(),
    // Progress, owned by the Trigger worker.
    processedItems: integer().default(0),
    totalItems: integer(),
    progressPct: integer().default(0),
  },
  (table) => [
    check(
      "BulkDownloadArchive_requesterType_check",
      sql`${table.requesterType} IS NULL OR ${table.requesterType} in ('USER', 'VIEWER')`,
    ),
    index("BulkDownloadArchive_organizationId_createdAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    index("BulkDownloadArchive_status_createdAt_idx").using(
      "btree",
      table.status.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    // Serves the expiry sweeps' keyset order; before this every batch sorted
    // the whole remaining COMPLETED set.
    index("BulkDownloadArchive_status_effectiveExpiry_idx").using(
      "btree",
      table.status.asc().nullsLast(),
      effectiveDownloadExpiry(table),
      table.id.asc().nullsLast(),
    ),
    index("BulkDownloadArchive_dedupeKey_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.dedupeKey.asc().nullsLast(),
    ),
    uniqueIndex("BulkDownloadArchive_live_dedupeKey_idx")
      .on(table.organizationId, table.dedupeKey)
      .where(
        sql`${table.dedupeKey} is not null and ${table.status} in ('QUEUED', 'RUNNING', 'CANCELLING', 'COMPLETED')`,
      ),
    index("BulkDownloadArchive_dataroomId_createdAt_idx").using(
      "btree",
      table.dataroomId.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "BulkDownloadArchive_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
