import { sql } from "drizzle-orm";
import {
  bigint,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, targetColumns, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { Organization } from "./organization.js";

export const Upload = pgTable(
  "Upload",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    key: text().notNull(),
    fileName: text().notNull(),
    contentType: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    multipartId: text(),
    ...targetColumns(),
    createdById: uuid(),
    expiresAt: utcTimestamp().notNull(),
    claimId: text(),
    claimedAt: utcTimestamp(),
    consumedAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("Upload_key_key").using("btree", table.key.asc().nullsLast()),
    index("Upload_unclaimed_expiresAt_idx")
      .using("btree", table.expiresAt.asc().nullsLast())
      .where(sql`${table.claimedAt} IS NULL`),
    index("Upload_organizationId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    index("Upload_createdById_idx")
      .using("btree", table.createdById.asc().nullsLast())
      .where(sql`${table.createdById} IS NOT NULL`),
    index("Upload_claimedAt_id_idx")
      .using(
        "btree",
        table.claimedAt.asc().nullsLast(),
        table.id.asc().nullsLast(),
      )
      .where(sql`${table.claimedAt} IS NOT NULL`),
    index("Upload_expiresAt_id_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("Upload_consumedAt_id_idx")
      .using(
        "btree",
        table.consumedAt.asc().nullsLast(),
        table.id.asc().nullsLast(),
      )
      .where(sql`${table.consumedAt} IS NOT NULL`),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Upload_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [User.id],
      name: "Upload_createdById_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);
