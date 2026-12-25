import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, nilUuidIfNull, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { dataRoom } from "./dataroom.js";
import { document, DocumentVersion } from "./document.js";
import {
  ContentStatus,
  NodeReviewState,
  NodeSpaceType,
  NodeType,
  PermissionOwnerType,
} from "./enums.js";
import { Link } from "./link.js";
import { Organization } from "./organization.js";
import { Tag } from "./tag.js";
import { Viewer } from "./view.js";
import { ViewerGroup } from "./viewer-group.js";

export const node = pgTable(
  "node",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    spaceType: NodeSpaceType().notNull(),
    dataRoomId: uuid(),
    nodeType: NodeType().notNull(),
    documentId: uuid(),
    parentId: uuid(),
    name: text().notNull(),
    nameKey: text().notNull(),
    nameOverridden: boolean().default(false).notNull(),
    // Byte-exact FI order (COLLATE "C").
    position: text().notNull(),
    indexNumber: integer(),
    status: ContentStatus().default("active").notNull(),
    deletedAt: utcTimestamp(),
    originalParentId: uuid(),
    documentVersionId: uuid(),
    uploadedByViewerId: uuid(),
    /** Set while a visitor upload awaits review; the per-link hides enforce it. */
    pendingReview: NodeReviewState(),
    ownerId: uuid(),
    createdBy: uuid(),
    updatedBy: uuid(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    rowVersion: integer().default(1).notNull(),
  },
  (table) => [
    uniqueIndex("node_room_position_key")
      .on(table.dataRoomId, nilUuidIfNull(table.parentId), table.position)
      .where(
        sql`${table.spaceType} = 'DATAROOM' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_lib_position_key")
      .on(table.organizationId, nilUuidIfNull(table.parentId), table.position)
      .where(
        sql`${table.spaceType} = 'LIBRARY' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_room_document_active_key")
      .on(table.dataRoomId, table.documentId)
      .where(
        sql`${table.spaceType} = 'DATAROOM' AND ${table.nodeType} = 'DOCUMENT' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_room_name_key")
      .on(table.dataRoomId, nilUuidIfNull(table.parentId), table.nameKey)
      .where(
        sql`${table.spaceType} = 'DATAROOM' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_lib_name_key")
      .on(table.organizationId, nilUuidIfNull(table.parentId), table.nameKey)
      .where(
        sql`${table.spaceType} = 'LIBRARY' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_lib_document_active_key")
      .on(table.documentId)
      .where(
        sql`${table.spaceType} = 'LIBRARY' AND ${table.nodeType} = 'DOCUMENT' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_personal_position_key")
      .on(
        table.organizationId,
        table.ownerId,
        nilUuidIfNull(table.parentId),
        table.position,
      )
      .where(
        sql`${table.spaceType} = 'PERSONAL' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_personal_name_key")
      .on(
        table.organizationId,
        table.ownerId,
        nilUuidIfNull(table.parentId),
        table.nameKey,
      )
      .where(
        sql`${table.spaceType} = 'PERSONAL' AND ${table.status} = 'active'`,
      ),
    uniqueIndex("node_personal_document_active_key")
      .on(table.ownerId, table.documentId)
      .where(
        sql`${table.spaceType} = 'PERSONAL' AND ${table.nodeType} = 'DOCUMENT' AND ${table.status} = 'active'`,
      ),

    index("node_room_parent_status_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.parentId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.position.asc().nullsLast(),
    ),
    index("node_lib_parent_status_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.parentId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.position.asc().nullsLast(),
    ),
    index("node_lib_parent_status_created_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.parentId.asc().nullsLast(),
        table.status.asc().nullsLast(),
        table.createdAt.desc().nullsLast(),
        table.id.asc().nullsLast(),
      )
      .where(sql`${table.spaceType} = 'LIBRARY'`),
    index("node_personal_parent_status_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.ownerId.asc().nullsLast(),
      table.parentId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.position.asc().nullsLast(),
    ),
    index("node_personal_created_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.ownerId.asc().nullsLast(),
        table.createdAt.desc().nullsFirst(),
        table.id.desc().nullsFirst(),
      )
      .where(
        sql`${table.spaceType} = 'PERSONAL' AND ${table.status} = 'active'`,
      ),
    index("node_org_folder_created_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.createdAt.desc().nullsFirst(),
        table.id.desc().nullsFirst(),
      )
      .where(sql`${table.nodeType} = 'FOLDER' AND ${table.status} = 'active'`),
    index("node_org_trash_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.deletedAt.asc().nullsLast(),
    ),
    index("node_documentId_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    index("node_parentId_idx").using("btree", table.parentId.asc().nullsLast()),
    index("node_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    index("node_org_name_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.name.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("node_dataRoomId_pendingReview_idx")
      .using("btree", table.dataRoomId.asc().nullsLast())
      .where(sql`${table.pendingReview} IS NOT NULL`),
    index("node_uploadedByViewerId_idx")
      .using("btree", table.uploadedByViewerId.asc().nullsLast())
      .where(sql`${table.uploadedByViewerId} IS NOT NULL`),
    index("node_createdBy_idx")
      .using("btree", table.createdBy.asc().nullsLast())
      .where(sql`${table.createdBy} IS NOT NULL`),
    index("node_updatedBy_idx")
      .using("btree", table.updatedBy.asc().nullsLast())
      .where(sql`${table.updatedBy} IS NOT NULL`),
    index("node_documentVersionId_idx").using(
      "btree",
      table.documentVersionId.asc().nullsLast(),
    ),

    check(
      "node_type_document_id",
      sql`
      ((${table.nodeType} = 'FOLDER' OR ${table.nodeType} = 'SECTION') AND ${table.documentId} IS NULL)
      OR (${table.nodeType} = 'DOCUMENT' AND ${table.documentId} IS NOT NULL)
    `,
    ),
    check(
      "node_space_scope_consistency",
      sql`
      (${table.spaceType} = 'DATAROOM' AND ${table.dataRoomId} IS NOT NULL)
      OR (${table.spaceType} = 'LIBRARY' AND ${table.dataRoomId} IS NULL)
      OR (${table.spaceType} = 'PERSONAL' AND ${table.dataRoomId} IS NULL AND ${table.ownerId} IS NOT NULL)
    `,
    ),
    check(
      "node_no_self_parent",
      sql`${table.parentId} IS DISTINCT FROM ${table.id}`,
    ),

    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "node_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "node_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "node_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: "node_parentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [table.documentVersionId],
      foreignColumns: [DocumentVersion.id],
      name: "node_documentVersionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.uploadedByViewerId],
      foreignColumns: [Viewer.id],
      name: "node_uploadedByViewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [User.id],
      name: "node_ownerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.createdBy],
      foreignColumns: [User.id],
      name: "node_createdBy_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.updatedBy],
      foreignColumns: [User.id],
      name: "node_updatedBy_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

/** Tags on a placement — same document can differ per room/folder. */
export const nodeTag = pgTable(
  "nodeTag",
  {
    nodeId: uuid().notNull(),
    tagId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.nodeId, table.tagId],
      name: "nodeTag_pkey",
    }),
    index("nodeTag_tagId_idx").using("btree", table.tagId.asc().nullsLast()),
    foreignKey({
      columns: [table.nodeId],
      foreignColumns: [node.id],
      name: "nodeTag_nodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.tagId],
      foreignColumns: [Tag.id],
      name: "nodeTag_tagId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

/** Grant on a node; effective access walks the parent chain. */
export const nodePermission = pgTable(
  "nodePermission",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    ownerType: PermissionOwnerType().notNull(),
    linkId: uuid(),
    groupId: uuid(),
    nodeId: uuid().notNull(),
    canView: boolean().default(true).notNull(),
    canDownload: boolean().default(false).notNull(),
    pendingReview: boolean().default(false).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("nodePermission_linkId_nodeId_key")
      .on(table.linkId, table.nodeId)
      .where(sql`${table.linkId} IS NOT NULL`),
    uniqueIndex("nodePermission_groupId_nodeId_key")
      .on(table.groupId, table.nodeId)
      .where(sql`${table.groupId} IS NOT NULL`),
    index("nodePermission_nodeId_idx").using(
      "btree",
      table.nodeId.asc().nullsLast(),
    ),
    index("nodePermission_linkId_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
    ),
    index("nodePermission_groupId_idx").using(
      "btree",
      table.groupId.asc().nullsLast(),
    ),
    check(
      "nodePermission_owner_type_consistency",
      sql`
      (${table.ownerType} = 'LINK' AND ${table.linkId} IS NOT NULL AND ${table.groupId} IS NULL)
      OR (${table.ownerType} = 'GROUP' AND ${table.groupId} IS NOT NULL AND ${table.linkId} IS NULL)
    `,
    ),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "nodePermission_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [ViewerGroup.id],
      name: "nodePermission_groupId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.nodeId],
      foreignColumns: [node.id],
      name: "nodePermission_nodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
