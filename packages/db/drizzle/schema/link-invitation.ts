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

import { createId, utcTimestamp } from "./_shared.js";
import { User } from "./auth.js";
import {
  InvitationDistributionMode,
  InvitationLinkContext,
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "./enums.js";
import { Link } from "./link.js";
import { Organization } from "./organization.js";
import { Viewer } from "./view.js";

export const LinkInvitationTemplate = pgTable(
  "LinkInvitationTemplate",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    name: text().notNull(),
    subject: text().notNull(),
    body: text().notNull(),
    linkTypeContext: InvitationLinkContext(),
    isDefault: boolean().default(false).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("LinkInvitationTemplate_organizationId_linkTypeContext_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.linkTypeContext.asc().nullsLast(),
    ),
    uniqueIndex("LinkInvitationTemplate_org_context_default_key")
      .on(table.organizationId, table.linkTypeContext)
      .where(
        sql`${table.isDefault} = true AND ${table.linkTypeContext} IS NOT NULL`,
      ),
    uniqueIndex("LinkInvitationTemplate_org_default_key")
      .on(table.organizationId)
      .where(
        sql`${table.isDefault} = true AND ${table.linkTypeContext} IS NULL`,
      ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "LinkInvitationTemplate_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const LinkInvitationCampaign = pgTable(
  "LinkInvitationCampaign",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    linkId: uuid().notNull(),
    sentByUserId: uuid(),
    templateId: uuid(),
    subject: text().notNull(),
    customMessage: text(),
    distributionMode: InvitationDistributionMode()
      .default("SINGLE_LINK")
      .notNull(),
    linkTypeContext: InvitationLinkContext().notNull(),
    status: InviteCampaignStatus().default("DRAFT").notNull(),
    scheduledAt: utcTimestamp(),
    triggerRunId: text(),
    sentAt: utcTimestamp(),
    sendCopyToSender: boolean().default(false).notNull(),
    recipientCount: integer().default(0).notNull(),
    metadata: jsonb(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("LinkInvitationCampaign_linkId_createdAt_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("LinkInvitationCampaign_organizationId_status_createdAt_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.status.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
    ),
    index("LinkInvitationCampaign_templateId_idx")
      .using("btree", table.templateId.asc().nullsLast())
      .where(sql`${table.templateId} IS NOT NULL`),
    index("LinkInvitationCampaign_sentByUserId_idx").using(
      "btree",
      table.sentByUserId.asc().nullsLast(),
    ),
    index("LinkInvitationCampaign_status_scheduledAt_idx").using(
      "btree",
      table.status.asc().nullsLast(),
      table.scheduledAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "LinkInvitationCampaign_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "LinkInvitationCampaign_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.sentByUserId],
      foreignColumns: [User.id],
      name: "LinkInvitationCampaign_sentByUserId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.templateId],
      foreignColumns: [LinkInvitationTemplate.id],
      name: "LinkInvitationCampaign_templateId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const LinkInvitationRecipient = pgTable(
  "LinkInvitationRecipient",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    campaignId: uuid().notNull(),
    recipientEmail: text().notNull(),
    viewerId: uuid(),
    childLinkId: uuid(),
    inviteTokenHash: text().notNull(),
    status: InvitationRecipientStatus().default("PENDING").notNull(),
    sentAt: utcTimestamp(),
    firstClickedAt: utcTimestamp(),
    firstViewedAt: utcTimestamp(),
    revokedAt: utcTimestamp(),
    bouncedAt: utcTimestamp(),
    complainedAt: utcTimestamp(),
    resendCount: integer().default(0).notNull(),
    resendId: text(),
    lastResentAt: utcTimestamp(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("LinkInvitationRecipient_campaignId_recipientEmail_key").using(
      "btree",
      table.campaignId.asc().nullsLast(),
      table.recipientEmail.asc().nullsLast(),
    ),
    index("LinkInvitationRecipient_campaignId_status_idx").using(
      "btree",
      table.campaignId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    uniqueIndex("LinkInvitationRecipient_childLinkId_key").using(
      "btree",
      table.childLinkId.asc().nullsLast(),
    ),
    uniqueIndex("LinkInvitationRecipient_inviteTokenHash_key")
      .using("btree", table.inviteTokenHash.asc().nullsLast())
      .where(sql`${table.inviteTokenHash} <> ''`),
    index("LinkInvitationRecipient_recipientEmail_idx").using(
      "btree",
      table.recipientEmail.asc().nullsLast(),
    ),
    index("LinkInvitationRecipient_resendId_idx").using(
      "btree",
      table.resendId.asc().nullsLast(),
    ),
    index("LinkInvitationRecipient_viewerId_idx").using(
      "btree",
      table.viewerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.campaignId],
      foreignColumns: [LinkInvitationCampaign.id],
      name: "LinkInvitationRecipient_campaignId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.childLinkId],
      foreignColumns: [Link.id],
      name: "LinkInvitationRecipient_childLinkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.viewerId],
      foreignColumns: [Viewer.id],
      name: "LinkInvitationRecipient_viewerId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const OrgInvitationSettings = pgTable(
  "OrganizationInvitationSettings",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    organizationId: uuid().notNull(),
    defaultDistributionMode: InvitationDistributionMode()
      .default("SINGLE_LINK")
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
    uniqueIndex("OrganizationInvitationSettings_organizationId_key").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "OrganizationInvitationSettings_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
