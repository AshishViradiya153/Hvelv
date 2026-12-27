import { sql } from "drizzle-orm";
import {
  boolean,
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
import { NotificationCategory, NotificationKind } from "./enums.js";
import { Organization } from "./organization.js";

export const Notification = pgTable(
  "Notification",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    userId: uuid().notNull(),
    dataRoomId: uuid(),
    kind: NotificationKind().notNull(),
    category: NotificationCategory().notNull(),
    body: text(),
    deepLink: text(),
    subscriptionKey: text(),
    dedupeKey: text(),
    count: integer().default(1).notNull(),
    readAt: utcTimestamp(),
    seenAt: utcTimestamp(),
    expiresAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index("Notification_org_user_created_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("Notification_unread_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.userId.asc().nullsLast(),
        table.createdAt.desc().nullsFirst(),
      )
      .where(sql`${table.readAt} IS NULL`),
    index("Notification_unseen_idx")
      .using(
        "btree",
        table.organizationId.asc().nullsLast(),
        table.userId.asc().nullsLast(),
        table.createdAt.desc().nullsFirst(),
      )
      .where(sql`${table.readAt} IS NULL AND ${table.seenAt} IS NULL`),
    index("Notification_org_user_thread_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.subscriptionKey.asc().nullsLast(),
    ),
    index("Notification_org_user_category_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.category.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("Notification_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    index("Notification_dataRoomId_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
    ),
    index("Notification_org_user_room_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
    ),
    index("Notification_expiresAt_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
    ),
    uniqueIndex("Notification_org_user_dedupe_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.dedupeKey.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Notification_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "Notification_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "Notification_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const NotificationPreference = pgTable(
  "NotificationPreference",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    userId: uuid().notNull(),
    kind: NotificationKind().notNull(),
    inApp: boolean().default(true).notNull(),
    email: boolean().default(true).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("NotificationPreference_userId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    uniqueIndex("NotificationPreference_org_user_kind_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
      table.kind.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "NotificationPreference_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "NotificationPreference_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
