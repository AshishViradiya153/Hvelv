import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { Link, LinkPreset } from "./link.js";
import { Organization } from "./organization.js";

export const Tag = pgTable(
  "Tag",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    color: text(),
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
    index("Tag_organizationId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    uniqueIndex("Tag_organizationId_lower_normalize_name_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      sql`lower(btrim(normalize(${table.name}, NFC)))`,
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Tag_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const LinkTag = pgTable(
  "LinkTag",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    linkId: uuid().notNull(),
    tagId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("LinkTag_linkId_tagId_key").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.tagId.asc().nullsLast(),
    ),
    index("LinkTag_tagId_idx").using("btree", table.tagId.asc().nullsLast()),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "LinkTag_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.tagId],
      foreignColumns: [Tag.id],
      name: "LinkTag_tagId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const LinkPresetTag = pgTable(
  "LinkPresetTag",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    linkPresetId: uuid().notNull(),
    tagId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("LinkPresetTag_linkPresetId_tagId_key").using(
      "btree",
      table.linkPresetId.asc().nullsLast(),
      table.tagId.asc().nullsLast(),
    ),
    index("LinkPresetTag_tagId_idx").using(
      "btree",
      table.tagId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.linkPresetId],
      foreignColumns: [LinkPreset.id],
      name: "LinkPresetTag_linkPresetId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.tagId],
      foreignColumns: [Tag.id],
      name: "LinkPresetTag_tagId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
