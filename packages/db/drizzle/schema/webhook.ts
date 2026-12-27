import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { HVELV_API_VERSION } from "@hvelv/shared/application";
import {
  WEBHOOK_DELIVERY_STATUSES,
  WEBHOOK_RUNNABLE_STATUSES,
} from "@hvelv/shared/webhooks/status";

import { createId, utcTimestamp } from "./_shared.js";
import { Organization } from "./organization.js";

export const WebhookEndpoint = pgTable(
  "WebhookEndpoint",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    targetUrl: text().notNull(),
    description: text(),
    operations: text().array().default([]),
    secret: text(),
    secretRotatedAt: utcTimestamp(),
    previousSecret: text(),
    consecutiveFailures: integer().default(0).notNull(),
    /** Start of the current unbroken failure streak; cleared by any success. */
    failingSince: utcTimestamp(),
    disabledAt: utcTimestamp(),
    /** MANUAL | AUTO_DISABLED — distinguishes operator pause from health disable. */
    disabledReason: text(),
    /** Per-endpoint payload version pin (envelope builders key off this). */
    apiVersion: text().default(HVELV_API_VERSION).notNull(),
    customHeaders: jsonb().$type<Record<string, string>>(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    rowVersion: integer().default(1).notNull(),
  },
  (table) => [
    index("WebhookEndpoint_createdAt_idx").using(
      "btree",
      table.createdAt.asc().nullsLast(),
    ),
    index("WebhookEndpoint_organizationId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("WebhookEndpoint_operations_idx").using("gin", table.operations),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "WebhookEndpoint_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const WebhookOutbox = pgTable(
  "WebhookOutbox",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    eventId: uuid().notNull().unique(),
    eventName: text().notNull(),
    objectName: text().notNull(),
    action: text().notNull(),
    record: jsonb().$type<Record<string, unknown>>().notNull(),
    /** Endpoint ids matched at mutation time (subscription snapshot). */
    matchedWebhookIds: uuid().array(),
    userId: uuid(),
    updatedFields: text().array(),
    workspaceSlug: text(),
    workspaceName: text(),
    occurredAt: utcTimestamp().notNull(),
    relayedAt: utcTimestamp(),
    claimedBy: text(),
    claimedUntil: utcTimestamp(),
    /** Relay runs that claimed this row. Dead-lettered once it hits the
     * sweep threshold so a stuck row never blocks deliveries forever. */
    attempts: integer().default(0).notNull(),
    /** Set once attempts hits the sweep threshold — row is excluded from re-triggering and purged on retention. */
    deadLetteredAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index("WebhookOutbox_organizationId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("WebhookOutbox_pending_createdAt_idx")
      .using("btree", table.createdAt.asc().nullsLast())
      .where(
        sql`${table.relayedAt} IS NULL AND ${table.deadLetteredAt} IS NULL`,
      ),
    index("WebhookOutbox_relayedAt_idx")
      .using("btree", table.relayedAt.asc().nullsLast())
      .where(sql`${table.relayedAt} IS NOT NULL`),
    index("WebhookOutbox_deadLetteredAt_idx")
      .using("btree", table.deadLetteredAt.asc().nullsLast())
      .where(sql`${table.deadLetteredAt} IS NOT NULL`),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "WebhookOutbox_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const WebhookDelivery = pgTable(
  "WebhookDelivery",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    webhookId: uuid().notNull(),
    eventId: uuid().notNull(),
    eventName: text().notNull(),
    deliveryId: text().notNull().unique(),
    targetUrl: text(),
    status: text().default("pending").notNull(),
    /** Payload version pinned at fan-out (snapshot; immune to later pin edits). */
    apiVersion: text(),
    attempts: integer().default(0).notNull(),
    lastHttpStatus: integer(),
    lastError: text(),
    requestBodyPreview: text(),
    requestBodySha256: text(),
    responsePreview: text(),
    responseBodySha256: text(),
    lastAttemptAt: utcTimestamp(),
    /** Operator clear tombstone: row + attempts retained until retention purge. */
    clearedAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("WebhookDelivery_webhookId_createdAt_id_idx").using(
      "btree",
      table.webhookId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("WebhookDelivery_webhookId_eventName_createdAt_id_idx").using(
      "btree",
      table.webhookId.asc().nullsLast(),
      table.eventName.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("WebhookDelivery_createdAt_idx").using(
      "btree",
      table.createdAt.asc().nullsLast(),
    ),
    index("WebhookDelivery_organizationId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    index("WebhookDelivery_pending_eventId_idx")
      .using("btree", table.eventId.asc().nullsLast())
      .where(sql`${table.status} = 'pending'`),
    // Stuck-delivery sweep: stale-running reclaim + pending/retrying scan.
    index("WebhookDelivery_running_lastAttemptAt_idx")
      .using("btree", table.lastAttemptAt.asc().nullsLast())
      .where(sql`${table.status} = 'running'`),
    index("WebhookDelivery_pending_updatedAt_idx")
      .using("btree", table.updatedAt.asc().nullsLast())
      .where(
        sql`${table.status} in (${sql.join(
          WEBHOOK_RUNNABLE_STATUSES.map((status) => sql`${status}`),
          sql`, `,
        )})`,
      ),
    check(
      "WebhookDelivery_status_check",
      sql`${table.status} in (${sql.join(
        WEBHOOK_DELIVERY_STATUSES.map((status) => sql`${status}`),
        sql`, `,
      )})`,
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "WebhookDelivery_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.webhookId],
      foreignColumns: [WebhookEndpoint.id],
      name: "WebhookDelivery_webhookId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const WebhookDeliveryAttempt = pgTable(
  "WebhookDeliveryAttempt",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    deliveryId: uuid().notNull(),
    attemptNo: integer().notNull(),
    startedAt: utcTimestamp().notNull(),
    finishedAt: utcTimestamp(),
    httpStatus: integer(),
    latencyMs: integer(),
    error: text(),
    requestBodyPreview: text(),
    requestBodySha256: text(),
    responsePreview: text(),
    responseBodySha256: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    uniqueIndex("WebhookDeliveryAttempt_deliveryId_attemptNo_key").on(
      table.deliveryId,
      table.attemptNo,
    ),
    index("WebhookDeliveryAttempt_organizationId_createdAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    foreignKey({
      columns: [table.deliveryId],
      foreignColumns: [WebhookDelivery.id],
      name: "WebhookDeliveryAttempt_deliveryId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "WebhookDeliveryAttempt_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
