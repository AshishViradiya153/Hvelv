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

import type { StoredSchedulePhase } from "@hvelv/shared/lib/schedulePhases";

import { createId, utcTimestamp } from "./_shared.js";
import { Plan, PlanInterval, SubStatus } from "./enums.js";
import { Organization } from "./organization.js";

export type {
  StoredSchedulePhase,
  StoredSchedulePhaseItem,
} from "@hvelv/shared/lib/schedulePhases";

export const OrgSubscription = pgTable(
  "OrgSubscription",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    plan: Plan(),
    status: SubStatus().default("incomplete").notNull(),
    stripeCustomerId: text(),
    stripeSubId: text(),
    planPriceId: text(),
    phases: jsonb()
      .$type<StoredSchedulePhase[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    seats: integer().default(1).notNull(),
    included: integer().default(1).notNull(),
    trialEndsAt: utcTimestamp(),
    trialWithCard: boolean().default(false).notNull(),
    lastSubEventAt: utcTimestamp(),
    periodEnd: utcTimestamp(),
    cancelAtEnd: boolean().default(false).notNull(),
    canceledAt: utcTimestamp(),
    currency: text().default("usd").notNull(),
    interval: PlanInterval().default("month").notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    retentionEndsAt: utcTimestamp(),
    trialReminderBoundary: utcTimestamp(),
    renewalReminderBoundary: utcTimestamp(),
    retentionWarningMailAt: utcTimestamp(),
    syncFailures: integer().default(0).notNull(),
    accessDeniedAt: utcTimestamp(),
    suspendedAt: utcTimestamp(),
    privateS3ItemId: text(),
    privateS3PriceId: text(),
    privateS3CancelAt: utcTimestamp(), // 90 days
    privateS3GraceEndsAt: utcTimestamp(),
    privateS3DisconnectedAt: utcTimestamp(),
  },
  (table) => [
    uniqueIndex("OrgSubscription_organizationId_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    index("OrgSubscription_retentionEndsAt_idx").using(
      "btree",
      table.retentionEndsAt.asc().nullsLast(),
    ),
    index("OrgSubscription_retentionWarningMailAt_idx").using(
      "btree",
      table.retentionWarningMailAt.asc().nullsLast(),
    ),
    index("OrgSubscription_status_idx").using(
      "btree",
      table.status.asc().nullsLast(),
    ),
    index("OrgSubscription_canceledAt_idx").using(
      "btree",
      table.canceledAt.asc().nullsLast(),
    ),
    uniqueIndex("OrgSubscription_stripeCustomerId_key").using(
      "btree",
      table.stripeCustomerId.asc().nullsLast(),
    ),
    uniqueIndex("OrgSubscription_stripeSubId_key").using(
      "btree",
      table.stripeSubId.asc().nullsLast(),
    ),
    index("OrgSubscription_trialEndsAt_idx").using(
      "btree",
      table.trialEndsAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "OrgSubscription_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const BillingCustomer = pgTable(
  "BillingCustomer",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    stripeCustomerId: text().notNull(),
    stripeCustomerEmail: text(),
    /** Null = unknown until a payment-method or card-sync event resolves it. */
    hasPaymentMethod: boolean(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("BillingCustomer_organizationId_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    uniqueIndex("BillingCustomer_stripeCustomerId_key").using(
      "btree",
      table.stripeCustomerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "BillingCustomer_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const BillingEntitlement = pgTable(
  "BillingEntitlement",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    key: text().notNull(),
    stripeCustomerId: text().notNull(),
    value: boolean().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("BillingEntitlement_organizationId_key_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.key.asc().nullsLast(),
    ),
    index("BillingEntitlement_stripeCustomerId_idx").using(
      "btree",
      table.stripeCustomerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "BillingEntitlement_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.stripeCustomerId],
      foreignColumns: [BillingCustomer.stripeCustomerId],
      name: "BillingEntitlement_stripeCustomerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const StripeEvent = pgTable(
  "StripeEvent",
  {
    id: text().primaryKey().notNull(),
    type: text().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    claimedAt: utcTimestamp(),
    handledAt: utcTimestamp(),
  },
  (table) => [
    index("StripeEvent_handledAt_idx").using(
      "btree",
      table.handledAt.asc().nullsLast(),
    ),
  ],
);
