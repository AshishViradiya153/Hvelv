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

import { createId, nilUuidIfNull, utcTimestamp } from "./_shared.js";
import { dataRoom } from "./dataroom.js";
import { Organization } from "./organization.js";
import { Viewer } from "./view.js";

export const ViewerGroup = pgTable(
  "ViewerGroup",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    description: text(),
    dataRoomId: uuid(),
    organizationId: uuid().notNull(),
    allowForEveryone: boolean().default(false).notNull(),
    enableAllowList: boolean().default(false).notNull(),
    allowList: text().array(),
    tags: jsonb(),
    archivedAt: utcTimestamp(),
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
    index("ViewerGroup_dataRoomId_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
    ),
    index("ViewerGroup_organizationId_archivedAt_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.archivedAt.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("ViewerGroup_organizationId_dataRoomId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.archivedAt.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("ViewerGroup_org_room_active_createdAt_id_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.dataRoomId.asc().nullsLast(),
        table.createdAt.desc().nullsFirst(),
        table.id.desc().nullsFirst(),
      )
      .where(sql`${table.archivedAt} is null`),
    uniqueIndex("ViewerGroup_active_name_key")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        nilUuidIfNull(table.dataRoomId),
        sql`lower(${table.name})`,
      )
      .where(sql`${table.archivedAt} is null`),
    index("ViewerGroup_tags_gin_idx").using("gin", table.tags),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "ViewerGroup_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "ViewerGroup_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const ViewerGroupMembership = pgTable(
  "ViewerGroupMembership",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    groupId: uuid().notNull(),
    viewerId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("ViewerGroupMembership_groupId_createdAt_id_idx").using(
      "btree",
      table.groupId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    uniqueIndex("ViewerGroupMembership_groupId_viewerId_key").using(
      "btree",
      table.groupId.asc().nullsLast(),
      table.viewerId.asc().nullsLast(),
    ),
    index("ViewerGroupMembership_viewerId_idx").using(
      "btree",
      table.viewerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [ViewerGroup.id],
      name: "ViewerGroupMembership_groupId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.viewerId],
      foreignColumns: [Viewer.id],
      name: "ViewerGroupMembership_viewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
