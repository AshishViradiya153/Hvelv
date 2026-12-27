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
import { BrandKitAppearanceMode, DataroomContentLayout } from "./enums.js";
import { Organization } from "./organization.js";

export const BrandKit = pgTable(
  "BrandKit",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    name: text().notNull(),
    isDefault: boolean().default(false).notNull(),
    logo: text(),
    logoClickUrl: text(),
    banner: text(),
    authTitle: text(),
    dataroomContentLayout: DataroomContentLayout().default("GALLERY").notNull(),
    appearanceMode: BrandKitAppearanceMode().default("SYSTEM").notNull(),
    showBanner: boolean().default(true).notNull(),
    showFolderTree: boolean().default(true).notNull(),
    showLastUpdatedDate: boolean().default(true).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("BrandKit_organizationId_isDefault_key")
      .on(table.organizationId)
      .where(sql`${table.isDefault} = true`),
    index("BrandKit_organizationId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    index("BrandKit_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "BrandKit_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
