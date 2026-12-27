import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { document } from "./document.js";
import { StorageImportJobStatus } from "./enums.js";
import { Organization } from "./organization.js";

export const storageImportJob = pgTable(
  "StorageImportJob",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    createdById: uuid(),
    status: StorageImportJobStatus().default("QUEUED").notNull(),
    triggerRunId: text(),
    errorMessage: text(),
    cancelled: boolean().default(false).notNull(),
    selection: jsonb().notNull(),
    destination: jsonb().notNull(),
    stats: jsonb(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    completedAt: utcTimestamp(),
  },
  (table) => [
    index("StorageImportJob_organizationId_createdAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("StorageImportJob_status_updatedAt_idx").using(
      "btree",
      table.status.asc().nullsLast(),
      table.updatedAt.asc().nullsLast(),
    ),
    index("StorageImportJob_createdById_idx")
      .using("btree", table.createdById.asc().nullsLast())
      .where(sql`${table.createdById} IS NOT NULL`),
    index("StorageImportJob_organizationId_status_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "StorageImportJob_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [User.id],
      name: "StorageImportJob_createdById_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const storageImportedObject = pgTable(
  "StorageImportedObject",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    bucket: text().notNull(),
    endpoint: text().notNull().default(""),
    sourceKey: text().notNull(),
    etag: text(),
    documentId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex(
      "StorageImportedObject_org_bucket_endpoint_sourceKey_key",
    ).using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.bucket.asc().nullsLast(),
      table.endpoint.asc().nullsLast(),
      table.sourceKey.asc().nullsLast(),
    ),
    index("StorageImportedObject_documentId_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "StorageImportedObject_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "StorageImportedObject_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
