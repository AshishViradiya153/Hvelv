import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { dataRoom } from "./dataroom.js";
import { document } from "./document.js";
import { ViewType } from "./enums.js";
import { Link } from "./link.js";
import { Organization } from "./organization.js";
import { ViewerGroup } from "./viewer-group.js";

export const View = pgTable(
  "View",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    linkId: uuid(),
    documentId: uuid(),
    dataRoomId: uuid(),
    dataRoomViewId: uuid(),
    viewerEmail: text(),
    viewerName: text(),
    verified: boolean().default(false).notNull(),
    viewedAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    downloadedAt: utcTimestamp(),
    isDownloadOnly: boolean().default(false).notNull(),
    viewType: ViewType().default("DOCUMENT_VIEW").notNull(),
    viewerId: uuid(),
    groupId: uuid(),
    isArchived: boolean().default(false).notNull(),
    organizationId: uuid().notNull(),
    verificationSyncedAt: utcTimestamp(),
  },
  (table) => [
    index("View_dataRoomId_organizationId_isArchived_viewedAt_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("View_dataRoomViewId_idx").using(
      "btree",
      table.dataRoomViewId.asc().nullsLast(),
    ),
    index("View_documentId_organizationId_isArchived_viewedAt_id_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index(
      "View_documentId_organizationId_isArchived_lower_viewerEmail_idx",
    ).using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      sql`lower(${table.viewerEmail})`,
    ),
    index("View_contact_aggregate_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.viewerId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.documentId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.linkId.asc().nullsLast(),
      table.viewType.asc().nullsLast(),
    ),
    index("View_viewerName_trgm_idx").using(
      "gin",
      table.viewerName.asc().op("gin_trgm_ops"),
    ),
    index("View_viewerEmail_trgm_idx").using(
      "gin",
      table.viewerEmail.asc().op("gin_trgm_ops"),
    ),
    index("View_linkId_dataRoomId_viewerId_viewType_viewedAt_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.viewerId.asc().nullsLast(),
      table.viewType.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
    ),
    index("View_linkId_organizationId_isArchived_viewedAt_id_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("View_linkId_organizationId_isArchived_documentId_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.documentId.asc().nullsLast(),
    ),
    index("View_linkId_viewType_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.viewType.asc().nullsLast(),
    ),
    index("View_verificationSyncedAt_idx").using(
      "btree",
      table.verificationSyncedAt.asc().nullsFirst(),
      table.dataRoomId.asc().nullsLast(),
      table.viewedAt.asc().nullsFirst(),
      table.id.asc().nullsFirst(),
    ),
    index("View_organizationId_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("View_organizationId_isArchived_viewedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("View_organizationId_viewType_isArchived_viewedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.viewType.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("View_organizationId_linkId_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.linkId.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("View_viewedAt_idx").using(
      "btree",
      table.viewedAt.desc().nullsFirst(),
    ),
    index("View_viewerId_documentId_idx").using(
      "btree",
      table.viewerId.asc().nullsLast(),
      table.documentId.asc().nullsLast(),
    ),
    index("View_groupId_dataRoomId_organizationId_viewType_viewedAt_idx").using(
      "btree",
      table.groupId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.organizationId.asc().nullsLast(),
      table.viewType.asc().nullsLast(),
      table.viewedAt.desc().nullsFirst(),
    ),
    index("View_viewerEmail_idx").using(
      "btree",
      table.viewerEmail.asc().nullsLast(),
    ),
    index("View_org_lower_viewerEmail_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      sql`lower(${table.viewerEmail})`,
      table.id.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "View_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "View_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [ViewerGroup.id],
      name: "View_groupId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "View_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "View_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.viewerId],
      foreignColumns: [Viewer.id],
      name: "View_viewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const Viewer = pgTable(
  "Viewer",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    email: text().notNull(),
    verified: boolean().default(false).notNull(),
    invitedAt: utcTimestamp(),
    isInternal: boolean().default(false).notNull(),
    isArchived: boolean().default(false).notNull(),
    tags: jsonb(),
    organizationId: uuid().notNull(),
    viewsCount: integer().default(0).notNull(),
    uploadsCount: integer().default(0).notNull(),
    lastViewedAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("Viewer_organizationId_email_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.email.asc().nullsLast(),
    ),
    index("Viewer_organizationId_isArchived_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("Viewer_organizationId_isArchived_email_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.email.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("Viewer_org_lower_email_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      sql`lower(${table.email})`,
      table.id.desc().nullsFirst(),
    ),
    index("Viewer_tags_gin_idx").using("gin", table.tags),
    index("Viewer_email_trgm_idx").using(
      "gin",
      table.email.asc().op("gin_trgm_ops"),
    ),
    index("Viewer_organizationId_viewsCount_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.viewsCount.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Viewer_organizationId_uploadsCount_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.uploadsCount.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Viewer_organizationId_lastViewedAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.lastViewedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Viewer_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
