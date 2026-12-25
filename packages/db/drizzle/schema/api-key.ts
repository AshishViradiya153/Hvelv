import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import { Organization } from "./organization.js";

export const ApiKey = pgTable(
  "ApiKey",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    name: text().notNull(),
    /** First chars of the secret (e.g. hv_live_ab12) — lookup aid + UI, never authenticates. */
    keyPrefix: text().notNull(),
    /** Keyed digest of the full secret — the authenticated lookup key. */
    keyHash: text().notNull(),
    /** Null = all datarooms; set = narrowed key. Applied inside the domain service. */
    dataroomIds: uuid().array(),
    /** Null = all links; set = link-scoped key. Applied inside the domain service. */
    linkIds: uuid().array(),
    /** "organization": acts as its own machine user and outlives its creator.
     *  "personal": acts as the creator and dies with their membership. */
    owner: text().notNull(),
    /** Identity requests run as: the machine user or the creator. */
    actorUserId: uuid().notNull(),
    /** Attribution only. */
    createdByUserId: uuid(),
    expiresAt: utcTimestamp(),
    lastUsedAt: utcTimestamp(),
    ipAllowlist: text().array(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      "ApiKey_dataroomIds_nonempty",
      sql`${table.dataroomIds} IS NULL OR cardinality(${table.dataroomIds}) > 0`,
    ),
    check(
      "ApiKey_owner_check",
      sql`${table.owner} in ('organization', 'personal')`,
    ),
    check(
      "ApiKey_linkIds_nonempty",
      sql`${table.linkIds} IS NULL OR cardinality(${table.linkIds}) > 0`,
    ),
    uniqueIndex("ApiKey_keyHash_key").using(
      "btree",
      table.keyHash.asc().nullsLast(),
    ),
    index("ApiKey_org_created_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("ApiKey_createdByUserId_idx").using(
      "btree",
      table.createdByUserId.asc().nullsLast(),
    ),
    index("ApiKey_actorUserId_idx").using(
      "btree",
      table.actorUserId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "ApiKey_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.createdByUserId],
      foreignColumns: [User.id],
      name: "ApiKey_createdByUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    // A personal key dies with its creator; a machine user only goes with its org.
    foreignKey({
      columns: [table.actorUserId],
      foreignColumns: [User.id],
      name: "ApiKey_actorUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const ApiKeyAudit = pgTable(
  "ApiKeyAudit",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    apiKeyId: uuid(),
    /** Who acted; null for system actions (member removal, demotion). */
    actorUserId: uuid(),
    action: text().notNull(),
    endpoint: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index("ApiKeyAudit_org_created_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("ApiKeyAudit_key_created_idx").using(
      "btree",
      table.apiKeyId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("ApiKeyAudit_actorUserId_idx").using(
      "btree",
      table.actorUserId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "ApiKeyAudit_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.actorUserId],
      foreignColumns: [User.id],
      name: "ApiKeyAudit_actorUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);
