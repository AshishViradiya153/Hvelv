import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";

export const Organization = pgTable(
  "Organization",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    slug: text().notNull(),
    logo: text(),
    description: text(),
    brandUrl: text(),
    socialLinks: jsonb(),
    timezone: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    metadata: text(),
  },
  (table) => [
    index("Organization_createdAt_idx").using(
      "btree",
      table.createdAt.asc().nullsLast(),
    ),
    uniqueIndex("Organization_slug_key").using(
      "btree",
      table.slug.asc().nullsLast(),
    ),
  ],
);

export const Member = pgTable(
  "Member",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    userId: uuid().notNull(),
    role: text().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    check(
      "Member_role_check",
      sql`${table.role} in ('owner', 'admin', 'member')`,
    ),
    index("Member_organizationId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Member_organizationId_role_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.role.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    uniqueIndex("Member_organizationId_userId_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.userId.asc().nullsLast(),
    ),
    index("Member_userId_idx").using("btree", table.userId.asc().nullsLast()),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Member_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "Member_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const Invitation = pgTable(
  "Invitation",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    email: text().notNull(),
    role: text().default("member").notNull(),
    status: text().notNull(),
    resendId: text(),
    tokenHash: text(),
    expiresAt: utcTimestamp().notNull(),
    inviterId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    check("Invitation_role_check", sql`${table.role} in ('member', 'admin')`),
    check(
      "Invitation_status_check",
      sql`${table.status} in ('pending', 'accepted', 'declined', 'cancelled', 'expired')`,
    ),
    index("Invitation_createdAt_idx").using(
      "btree",
      table.createdAt.asc().nullsLast(),
    ),
    index("Invitation_email_idx").using("btree", table.email.asc().nullsLast()),
    index("Invitation_expiresAt_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
    ),
    index("Invitation_inviterId_idx").using(
      "btree",
      table.inviterId.asc().nullsLast(),
    ),
    index("Invitation_organizationId_email_status_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.email.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index("Invitation_organizationId_status_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Invitation_organizationId_status_expiresAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.expiresAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("Invitation_status_idx").using(
      "btree",
      table.status.asc().nullsLast(),
    ),
    index("Invitation_resendId_idx").using(
      "btree",
      table.resendId.asc().nullsLast(),
    ),
    index("Invitation_tokenHash_idx").using(
      "btree",
      table.tokenHash.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.inviterId],
      foreignColumns: [User.id],
      name: "Invitation_inviterId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Invitation_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const OrgStorageCredential = pgTable(
  "OrgStorageCredential",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    accessKeyIdEncrypted: text().notNull(),
    secretAccessKeyEncrypted: text().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("OrgStorageCredential_organizationId_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "OrgStorageCredential_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
