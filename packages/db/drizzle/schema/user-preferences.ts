import { sql } from "drizzle-orm";
import {
  foreignKey,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { NewContentPolicyEnum } from "./enums.js";

export const UserPreferences = pgTable(
  "UserPreferences",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    userId: uuid().notNull(),
    timezone: text(),
    language: text(),
    dateFormat: text(),
    timeFormat: text(),
    dataroomNewContentPermissionPolicy: NewContentPolicyEnum()
      .default("AUTO_INCLUDE")
      .notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("UserPreferences_userId_key").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "UserPreferences_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
