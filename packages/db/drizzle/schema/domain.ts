import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { Organization } from "./organization.js";

export const Domain = pgTable(
  "Domain",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    slug: text().notNull(),
    verified: boolean().default(false).notNull(),
    expiredUrl: text(),
    notFoundUrl: text(),
    primary: boolean().default(false).notNull(),
    archived: boolean().default(false).notNull(),
    lastChecked: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    invalidSince: utcTimestamp(),
    organizationId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("Domain_lastChecked_idx").using(
      "btree",
      table.lastChecked.asc().nullsLast(),
    ),
    index("Domain_organizationId_archived_primary_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.archived.asc().nullsLast(),
      table.primary.asc().nullsLast(),
    ),
    uniqueIndex("Domain_organizationId_slug_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.slug.asc().nullsLast(),
    ),
    uniqueIndex("Domain_slug_verified_key")
      .using("btree", table.slug.asc().nullsLast())
      .where(sql`${table.verified} = true and ${table.archived} = false`),
    uniqueIndex("Domain_organizationId_primary_key")
      .on(table.organizationId)
      .where(sql`${table.primary} = true`),
    index("Domain_organizationId_verified_lastChecked_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.verified.asc().nullsLast(),
      table.lastChecked.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Domain_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
