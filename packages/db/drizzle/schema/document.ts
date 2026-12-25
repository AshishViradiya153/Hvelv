import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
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

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import {
  ContentStatus,
  DocumentStorageType,
  PageProcessingStatus,
  ViewOrientation,
} from "./enums.js";
import { Link } from "./link.js";
import { Organization } from "./organization.js";
import { View, Viewer } from "./view.js";

export const document = pgTable(
  "document",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    description: text(),
    type: text(),
    contentType: text(),
    storageType: DocumentStorageType().default("S3_PATH").notNull(),
    externalUri: text(),
    originalFilePath: text(),
    originalFileName: text(),
    fileSize: bigint({ mode: "number" }).notNull().default(0),
    downloadOnly: boolean().default(false).notNull(),
    // Owner intent only; `downloadOnly` is the effective flag (intent OR
    // current primary version's file profile) recomputed on version change.
    downloadOnlyIntent: boolean().default(false).notNull(),
    viewOrientation: ViewOrientation().default("HORIZONTAL").notNull(),
    status: ContentStatus().default("active").notNull(),
    pageCount: integer().default(1),
    viewCount: integer().default(0).notNull(),
    linkCount: integer().default(0).notNull(),
    organizationId: uuid().notNull(),
    ownerId: uuid(),
    uploadedByViewerId: uuid(),
    sourceViewId: uuid().references((): AnyPgColumn => View.id, {
      onUpdate: "cascade",
      onDelete: "set null",
    }),
    sourceLinkId: uuid().references((): AnyPgColumn => Link.id, {
      onUpdate: "cascade",
      onDelete: "set null",
    }),
    isAgreement: boolean().default(false).notNull(),
    isArchived: boolean().default(false).notNull(),
    metadata: jsonb(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    rowVersion: integer().default(1).notNull(),
    deletedAt: utcTimestamp(),
  },
  (table) => [
    index("document_deletedAt_idx").using(
      "btree",
      table.deletedAt.asc().nullsLast(),
    ),
    // Powers the idempotent tus-finalize dedup lookup (key already finalized?).
    index("document_organizationId_originalFilePath_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.originalFilePath.asc().nullsLast(),
    ),
    index("document_organizationId_isAgreement_isArchived_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isAgreement.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
    ),
    index("document_organizationId_ownerId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.ownerId.asc().nullsLast(),
    ),
    index("document_organizationId_status_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),

    index("document_ownerId_status_idx").using(
      "btree",
      table.ownerId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index("document_sourceViewId_idx")
      .using("btree", table.sourceViewId.asc().nullsLast())
      .where(sql`${table.sourceViewId} IS NOT NULL`),
    index("document_sourceLinkId_idx").using(
      "btree",
      table.sourceLinkId.asc().nullsLast(),
    ),
    index("document_sourceLink_upload_status_updatedAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.sourceLinkId.asc().nullsLast(),
      table.uploadedByViewerId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
    ),
    index("document_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    index("document_uploadedByViewerId_idx").using(
      "btree",
      table.uploadedByViewerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "document_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [User.id],
      name: "document_ownerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.uploadedByViewerId],
      foreignColumns: [Viewer.id],
      name: "document_uploadedByViewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const DocumentVersion = pgTable(
  "DocumentVersion",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    documentId: uuid().notNull(),
    versionNumber: integer().default(1).notNull(),
    versionName: text(),
    type: text(),
    contentType: text(),
    storageType: DocumentStorageType().default("S3_PATH").notNull(),
    externalUri: text(),
    originalFilePath: text(),
    originalFileName: text(),
    fileSize: bigint({ mode: "number" }).notNull().default(0),
    pageCount: integer().default(1),
    hasPages: boolean().default(false).notNull(),
    length: integer(),
    transcodedFilePath: text(),
    convertedPdfPath: text(),
    bucket: text(),
    region: text(),
    provider: text(),
    endpoint: text(),
    credentialId: text(),
    keyPrefix: text(),
    forcePathStyle: boolean(),
    sheetsName: text().array(),
    isPrimary: boolean().default(false).notNull(),
    processingStatus: PageProcessingStatus().default("PENDING").notNull(),
    processingError: text(),
    processingAttempts: integer().default(0).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    createdById: uuid(),
  },
  (table) => [
    index("DocumentVersion_createdById_idx").using(
      "btree",
      table.createdById.asc().nullsLast(),
    ),
    uniqueIndex("DocumentVersion_documentId_versionNumber_key").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.versionNumber.asc().nullsLast(),
    ),
    uniqueIndex("DocumentVersion_documentId_primary_key")
      .using("btree", table.documentId.asc().nullsLast())
      .where(sql`${table.isPrimary}`),
    index("DocumentVersion_documentId_isPrimary_versionNumber_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.isPrimary.asc().nullsLast(),
      table.versionNumber.desc().nullsFirst(),
    ),
    index("DocumentVersion_documentId_versionNumber_id_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.versionNumber.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("DocumentVersion_originalFilePath_idx").using(
      "btree",
      table.originalFilePath.asc().nullsLast(),
    ),
    index("DocumentVersion_documentId_originalFilePath_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.originalFilePath.asc().nullsLast(),
    ),
    index("DocumentVersion_transcodedFilePath_idx").using(
      "btree",
      table.transcodedFilePath.asc().nullsLast(),
    ),
    index("DocumentVersion_convertedPdfPath_idx").using(
      "btree",
      table.convertedPdfPath.asc().nullsLast(),
    ),
    index("DocumentVersion_processingStatus_hasPages_idx").using(
      "btree",
      table.processingStatus.asc().nullsLast(),
      table.hasPages.asc().nullsLast(),
    ),
    index("DocumentVersion_processingStatus_updatedAt_id_idx").using(
      "btree",
      table.processingStatus.asc().nullsLast(),
      table.updatedAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [User.id],
      name: "DocumentVersion_createdById_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "DocumentVersion_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const DocumentVersionOperation = pgTable(
  "DocumentVersionOperation",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    documentId: uuid().notNull(),
    operationType: text().notNull(),
    previousVersionId: uuid(),
    previousVersionNumber: integer(),
    targetVersionId: uuid().notNull(),
    targetVersionNumber: integer().notNull(),
    actorId: uuid(),
    reason: text(),
    idempotencyKeyHash: text(),
    status: text().default("COMPLETED").notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("DocumentVersionOperation_org_idempotency_key")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.idempotencyKeyHash.asc().nullsLast(),
      )
      .where(sql`${table.idempotencyKeyHash} IS NOT NULL`),
    index("DocumentVersionOperation_document_createdAt_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "DocumentVersionOperation_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "DocumentVersionOperation_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [User.id],
      name: "DocumentVersionOperation_actorId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const page = pgTable(
  "page",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    documentVersionId: uuid().notNull(),
    pageNumber: integer().notNull(),
    originalPath: text(),
    pageLinks: jsonb(),
    metadata: jsonb(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("page_originalPath_idx").using(
      "btree",
      table.originalPath.asc().nullsLast(),
    ),
    uniqueIndex("page_documentVersionId_pageNumber_key").using(
      "btree",
      table.documentVersionId.asc().nullsLast(),
      table.pageNumber.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.documentVersionId],
      foreignColumns: [DocumentVersion.id],
      name: "page_documentVersionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
