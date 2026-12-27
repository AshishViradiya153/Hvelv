import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { Organization } from "./organization.js";

export const dataRoom = pgTable(
  "dataRoom",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    description: text(),
    organizationId: uuid().notNull(),
    enableQA: boolean().default(false).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    rowVersion: integer().default(1).notNull(),
    isArchived: boolean().default(false).notNull(),
    ownerId: uuid().notNull(),
    tags: jsonb(),
    roomOnlyUploads: boolean().default(true).notNull(),
    purposeType: text(),
    customPurpose: text(),
  },
  (table) => [
    index("dataRoom_createdAt_idx").using(
      "btree",
      table.createdAt.asc().nullsLast(),
    ),
    index("dataRoom_organizationId_isArchived_updatedAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
    ),
    index("dataRoom_organizationId_isArchived_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("dataRoom_ownerId_idx").using(
      "btree",
      table.ownerId.asc().nullsLast(),
    ),
    index("dataRoom_tags_gin_idx").using("gin", table.tags),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "dataRoom_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [User.id],
      name: "dataRoom_ownerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
  ],
);

export const dataRoomExcludedMember = pgTable(
  "dataRoomExcludedMember",
  {
    dataRoomId: uuid().notNull(),
    userId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.dataRoomId, table.userId],
      name: "dataRoomExcludedMember_pkey",
    }),
    index("dataRoomExcludedMember_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "dataRoomExcludedMember_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "dataRoomExcludedMember_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
