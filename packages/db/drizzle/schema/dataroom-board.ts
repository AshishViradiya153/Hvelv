import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { dataRoom } from "./dataroom.js";
import { document } from "./document.js";
import {
  BoardItemRequestStatus,
  BoardItemSubmissionStatus,
  DataRoomBoardItemActionType,
  DataRoomBoardItemStatus,
} from "./enums.js";
import { Link } from "./link.js";
import { node } from "./node.js";
import { Viewer } from "./view.js";

export const dataRoomBoardSection = pgTable(
  "dataRoomBoardSection",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    dataRoomId: uuid().notNull(),
    name: text().notNull(),
    description: text(),
    orderIndex: integer().default(0).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("dataRoomBoardSection_dataRoomId_orderIndex_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.orderIndex.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "dataRoomBoardSection_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const dataRoomBoardItem = pgTable(
  "dataRoomBoardItem",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    dataRoomId: uuid().notNull(),
    sectionId: uuid(),
    status: DataRoomBoardItemStatus().default("OPEN").notNull(),
    requestStatus: BoardItemRequestStatus(),
    parentItemId: uuid(),
    title: text().notNull(),
    description: text(),
    startAt: utcTimestamp(),
    dueAt: utcTimestamp(),
    createdByUserId: uuid(),
    // Fractional-index key: byte order (COLLATE "C").
    orderIndex: text().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    completedAt: utcTimestamp(),
    archivedAt: utcTimestamp(),
  },
  (table) => [
    index("dataRoomBoardItem_dataRoomId_sectionId_orderIndex_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.sectionId.asc().nullsLast(),
      table.orderIndex.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dataRoomId_status_orderIndex_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.orderIndex.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dataRoomId_requestStatus_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.requestStatus.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_createdByUserId_idx").using(
      "btree",
      table.createdByUserId.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dueAt_idx").using(
      "btree",
      table.dueAt.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dataRoomId_title_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.title.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dataRoomId_startAt_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.startAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_dataRoomId_dueAt_id_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.dueAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    // Overdue filter: status IN (OPEN, IN_PROGRESS) AND dueAt + 1 day <= now().
    index("dataRoomBoardItem_overdue_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.dueAt.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_parentItemId_idx").using(
      "btree",
      table.parentItemId.asc().nullsLast(),
    ),
    index("dataRoomBoardItem_title_trgm_idx").using(
      "gin",
      table.title.asc().op("gin_trgm_ops"),
    ),
    foreignKey({
      columns: [table.createdByUserId],
      foreignColumns: [User.id],
      name: "dataRoomBoardItem_createdByUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "dataRoomBoardItem_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.parentItemId],
      foreignColumns: [table.id],
      name: "dataRoomBoardItem_parentItemId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.sectionId],
      foreignColumns: [dataRoomBoardSection.id],
      name: "dataRoomBoardItem_sectionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const dataRoomBoardItemAction = pgTable(
  "dataRoomBoardItemAction",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    itemId: uuid().notNull(),
    type: DataRoomBoardItemActionType().notNull(),
    linkName: text(),
    linkUrl: text(),
    documentId: uuid(),
    uploadNodeId: uuid(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("dataRoomBoardItemAction_documentId_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    uniqueIndex("dataRoomBoardItemAction_itemId_key").using(
      "btree",
      table.itemId.asc().nullsLast(),
    ),
    index("dataRoomBoardItemAction_type_idx").using(
      "btree",
      table.type.asc().nullsLast(),
    ),
    index("dataRoomBoardItemAction_uploadNodeId_idx").using(
      "btree",
      table.uploadNodeId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "dataRoomBoardItemAction_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [dataRoomBoardItem.id],
      name: "dataRoomBoardItemAction_itemId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.uploadNodeId],
      foreignColumns: [node.id],
      name: "dataRoomBoardItemAction_uploadNodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const dataRoomBoardItemAssignee = pgTable(
  "dataRoomBoardItemAssignee",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    itemId: uuid().notNull(),
    userId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("dataRoomBoardItemAssignee_itemId_userId_key").using(
      "btree",
      table.itemId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
    ),
    index("dataRoomBoardItemAssignee_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [dataRoomBoardItem.id],
      name: "dataRoomBoardItemAssignee_itemId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "dataRoomBoardItemAssignee_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const dataRoomBoardItemComment = pgTable(
  "dataRoomBoardItemComment",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    itemId: uuid().notNull(),
    body: text().notNull(),
    userId: uuid(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("dataRoomBoardItemComment_itemId_createdAt_idx").using(
      "btree",
      table.itemId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("dataRoomBoardItemComment_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [dataRoomBoardItem.id],
      name: "dataRoomBoardItemComment_itemId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "dataRoomBoardItemComment_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const dataRoomBoardItemSubmission = pgTable(
  "dataRoomBoardItemSubmission",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    itemId: uuid().notNull(),
    dataRoomId: uuid().notNull(),
    documentId: uuid().notNull(),
    linkId: uuid().notNull(),
    viewerId: uuid().notNull(),
    status: BoardItemSubmissionStatus().default("PENDING_REVIEW").notNull(),
    rejectionReason: text(),
    reviewedByUserId: uuid(),
    reviewedAt: utcTimestamp(),
    supersededBySubmissionId: uuid(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("dataRoomBoardItemSubmission_documentId_key").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    index("dataRoomBoardItemSubmission_itemId_status_idx").using(
      "btree",
      table.itemId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index("dataRoomBoardItemSubmission_dataRoomId_status_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index("dataRoomBoardItemSubmission_linkId_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
    ),
    index("dataRoomBoardItemSubmission_reviewedByUserId_idx")
      .using("btree", table.reviewedByUserId.asc().nullsLast())
      .where(sql`${table.reviewedByUserId} IS NOT NULL`),
    index("dataRoomBoardItemSubmission_supersededBySubmissionId_idx")
      .using("btree", table.supersededBySubmissionId.asc().nullsLast())
      .where(sql`${table.supersededBySubmissionId} IS NOT NULL`),
    index("dataRoomBoardItemSubmission_viewerId_idx").using(
      "btree",
      table.viewerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [dataRoomBoardItem.id],
      name: "dataRoomBoardItemSubmission_itemId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "dataRoomBoardItemSubmission_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "dataRoomBoardItemSubmission_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "dataRoomBoardItemSubmission_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.viewerId],
      foreignColumns: [Viewer.id],
      name: "dataRoomBoardItemSubmission_viewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.reviewedByUserId],
      foreignColumns: [User.id],
      name: "dataRoomBoardItemSubmission_reviewedByUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.supersededBySubmissionId],
      foreignColumns: [table.id],
      name: "dataRoomBoardItemSubmission_supersededBySubmissionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const dataRoomLinkBoardSection = pgTable(
  "dataRoomLinkBoardSection",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    linkId: uuid().notNull(),
    sectionId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("dataRoomLinkBoardSection_linkId_sectionId_key").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.sectionId.asc().nullsLast(),
    ),
    index("dataRoomLinkBoardSection_sectionId_idx").using(
      "btree",
      table.sectionId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "dataRoomLinkBoardSection_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.sectionId],
      foreignColumns: [dataRoomBoardSection.id],
      name: "dataRoomLinkBoardSection_sectionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
