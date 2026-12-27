import { sql } from "drizzle-orm";
import {
  boolean,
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

import { createId, utcTimestamp } from "./_shared.js";
import { BrandKit } from "./brand-kit.js";
import { dataRoom } from "./dataroom.js";
import { document, DocumentVersion } from "./document.js";
import { Domain } from "./domain.js";
import {
  CustomFieldType,
  LinkAudienceType,
  LinkType,
  NewContentPolicyEnum,
  ViewerManagePerm,
} from "./enums.js";
import { node } from "./node.js";
import { Organization } from "./organization.js";
import { View } from "./view.js";
import { ViewerGroup } from "./viewer-group.js";

export const Link = pgTable(
  "Link",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    documentId: uuid(),
    dataRoomId: uuid(),
    linkType: LinkType().default("DOCUMENT_LINK").notNull(),
    name: text(),
    description: text(),
    expiresAt: utcTimestamp(),
    password: text(),
    allowList: text().array(),
    denyList: text().array(),
    enableAllowList: boolean().default(false),
    enableDenyList: boolean().default(false),
    emailProtected: boolean().default(true).notNull(),
    emailAuthenticated: boolean().default(false).notNull(),
    allowDownload: boolean().default(false),
    isArchived: boolean().default(false).notNull(),
    isActive: boolean().default(true).notNull(),
    viewsCount: integer().default(0).notNull(),
    domainId: uuid(),
    key: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    rowVersion: integer().default(1).notNull(),
    enableNotification: boolean().default(true).notNull(),
    enableScreenshotProtection: boolean().default(false),
    enableScreenFencing: boolean().default(false),
    enableSearch: boolean().default(false),
    enableAgreement: boolean().default(false),
    agreementDocumentId: uuid(),
    enableWatermark: boolean().default(false),
    watermarkConfigId: uuid(),
    watermarkConfigJson: jsonb(),
    audienceType: LinkAudienceType().default("GENERAL").notNull(),
    groupId: uuid(),
    metaTitle: text(),
    metaDescription: text(),
    metaImage: text(),
    metaFavicon: text(),
    enableCustomMetaTag: boolean().default(false),
    enableEmbed: boolean().default(false).notNull(),
    enableIndexFile: boolean().default(false),
    viewerUploadEnabled: boolean().default(false).notNull(),
    viewerFolderUploadEnabled: boolean().default(false).notNull(),
    viewerManagePermissions: ViewerManagePerm().array().default([]).notNull(),
    dataroomNewContentPermissionPolicy: NewContentPolicyEnum(),
    pauseWhenMuted: boolean().default(false),
    disablePlaybackSpeedChange: boolean().default(false),
    disableFastForward: boolean().default(false),
    organizationId: uuid().notNull(),
    fileRequestNodeId: uuid(),
    fileRequestDataRoomNodeId: uuid(),
    parentLinkId: uuid(),
    brandKitId: uuid(),
  },
  (table) => [
    check(
      "Link_viewerManagePermissions_check",
      sql`(
        (${table.linkType} = 'FILE_REQUEST_LINK'::"LinkType"
          OR (${table.linkType} = 'DATAROOM_LINK'::"LinkType" AND ${table.viewerUploadEnabled} = true)
          OR cardinality(${table.viewerManagePermissions}) = 0)
        AND NOT (
          'replace'::"ViewerManagePerm" = ANY(${table.viewerManagePermissions})
          AND 'version'::"ViewerManagePerm" = ANY(${table.viewerManagePermissions})
        )
        AND COALESCE(cardinality(array_positions(${table.viewerManagePermissions}, 'replace'::"ViewerManagePerm")), 0) <= 1
        AND COALESCE(cardinality(array_positions(${table.viewerManagePermissions}, 'version'::"ViewerManagePerm")), 0) <= 1
        AND COALESCE(cardinality(array_positions(${table.viewerManagePermissions}, 'delete'::"ViewerManagePerm")), 0) <= 1
      )`,
    ),
    index("Link_agreementDocumentId_idx").using(
      "btree",
      table.agreementDocumentId.asc().nullsLast(),
    ),
    index("Link_dataRoomId_linkType_idx").using(
      "btree",
      table.dataRoomId.asc().nullsLast(),
      table.linkType.asc().nullsLast(),
    ),
    index("Link_documentId_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
    ),
    uniqueIndex("Link_domainId_key_key").using(
      "btree",
      table.domainId.asc().nullsLast(),
      table.key.asc().nullsLast(),
    ),
    uniqueIndex("Link_defaultDomain_key_key")
      .on(table.key)
      .where(sql`${table.domainId} IS NULL AND ${table.key} IS NOT NULL`),
    index("Link_fileRequestDataRoomNodeId_idx").using(
      "btree",
      table.fileRequestDataRoomNodeId.asc().nullsLast(),
    ),
    index("Link_fileRequestNodeId_idx").using(
      "btree",
      table.fileRequestNodeId.asc().nullsLast(),
    ),
    index("Link_groupId_idx").using("btree", table.groupId.asc().nullsLast()),
    index("Link_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    index("Link_key_trgm_idx").using("gin", table.key.asc().op("gin_trgm_ops")),
    index("Link_key_lookup_idx")
      .using("btree", sql`lower(normalize(${table.key}, NFC))`)
      .where(sql`${table.key} IS NOT NULL`),
    index("Link_domainId_key_lookup_idx")
      .using(
        "btree",
        table.domainId.asc().nullsLast(),
        sql`lower(normalize(${table.key}, NFC))`,
      )
      .where(sql`${table.key} IS NOT NULL`),
    index("Link_organizationId_isArchived_dataRoomId_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_isArchived_documentId_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.documentId.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_isArchived_expiresAt_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.expiresAt.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_isArchived_groupId_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.groupId.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_isArchived_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("Link_organizationId_isArchived_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_viewsCount_updatedAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.viewsCount.desc().nullsFirst(),
      table.updatedAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("Link_org_room_linkType_archived_active_name_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.dataRoomId.asc().nullsLast(),
      table.linkType.asc().nullsLast(),
      table.isArchived.asc().nullsLast(),
      table.isActive.asc().nullsLast(),
      table.name.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    index("Link_organizationId_parentLinkId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.parentLinkId.asc().nullsLast(),
    ),
    index("Link_parentLinkId_idx").using(
      "btree",
      table.parentLinkId.asc().nullsLast(),
    ),
    index("Link_brandKitId_idx").using(
      "btree",
      table.brandKitId.asc().nullsLast(),
    ),
    index("Link_watermarkConfigId_idx").using(
      "btree",
      table.watermarkConfigId.asc().nullsLast(),
    ),
    index("Link_expiresAt_id_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
      table.id.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.agreementDocumentId],
      foreignColumns: [document.id],
      name: "Link_agreementDocumentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.dataRoomId],
      foreignColumns: [dataRoom.id],
      name: "Link_dataRoomId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "Link_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.domainId],
      foreignColumns: [Domain.id],
      name: "Link_domainId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.fileRequestDataRoomNodeId],
      foreignColumns: [node.id],
      name: "Link_fileRequestDataRoomNodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.fileRequestNodeId],
      foreignColumns: [node.id],
      name: "Link_fileRequestNodeId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.groupId],
      foreignColumns: [ViewerGroup.id],
      name: "Link_groupId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "Link_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.parentLinkId],
      foreignColumns: [table.id],
      name: "Link_parentLinkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.watermarkConfigId],
      foreignColumns: [watermarkConfig.id],
      name: "Link_watermarkConfigId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.brandKitId],
      foreignColumns: [BrandKit.id],
      name: "Link_brandKitId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const LinkPreset = pgTable(
  "LinkPreset",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    organizationId: uuid().notNull(),
    enableCustomMetaTag: boolean().default(false),
    metaTitle: text(),
    metaDescription: text(),
    metaImage: text(),
    metaFavicon: text(),
    enableNotification: boolean().default(false).notNull(),
    emailProtected: boolean().default(true),
    emailAuthenticated: boolean().default(false),
    allowDownload: boolean().default(false),
    enableAllowList: boolean().default(false),
    allowList: text().array(),
    enableDenyList: boolean().default(false),
    denyList: text().array(),
    enableScreenshotProtection: boolean().default(false),
    enableScreenFencing: boolean().default(false),
    enableSearch: boolean().default(false),
    expiresAt: utcTimestamp(),
    enablePassword: boolean().default(false),
    password: text(),
    enableWatermark: boolean().default(false),
    watermarkConfigId: uuid(),
    watermarkConfigJson: jsonb(),
    enableAgreement: boolean().default(false),
    agreementDocumentId: uuid(),
    enableCustomFields: boolean().default(false),
    customFields: jsonb(),
    pauseWhenMuted: boolean().default(false),
    disablePlaybackSpeedChange: boolean().default(false),
    disableFastForward: boolean().default(false),
    isDefault: boolean().default(false).notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    enableIndexFile: boolean().default(false),
    viewerUploadEnabled: boolean().default(false),
    brandKitId: uuid(),
  },
  (table) => [
    uniqueIndex("LinkPreset_organizationId_isDefault_key")
      .on(table.organizationId)
      .where(sql`${table.isDefault} = true`),
    index("LinkPreset_organizationId_createdAt_id_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("LinkPreset_watermarkConfigId_idx").using(
      "btree",
      table.watermarkConfigId.asc().nullsLast(),
    ),
    index("LinkPreset_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    index("LinkPreset_agreementDocumentId_idx").using(
      "btree",
      table.agreementDocumentId.asc().nullsLast(),
    ),
    index("LinkPreset_brandKitId_idx").using(
      "btree",
      table.brandKitId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "LinkPreset_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [table.agreementDocumentId],
      foreignColumns: [document.id],
      name: "LinkPreset_agreementDocumentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.watermarkConfigId],
      foreignColumns: [watermarkConfig.id],
      name: "LinkPreset_watermarkConfigId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [table.brandKitId],
      foreignColumns: [BrandKit.id],
      name: "LinkPreset_brandKitId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
  ],
);

export const CustomField = pgTable(
  "CustomField",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    type: CustomFieldType().notNull(),
    identifier: text().notNull(),
    label: text().notNull(),
    placeholder: text(),
    required: boolean().default(false).notNull(),
    options: text().array(),
    disabled: boolean().default(false).notNull(),
    linkId: uuid().notNull(),
    orderIndex: integer().default(0).notNull(),
  },
  (table) => [
    index("CustomField_linkId_idx").using(
      "btree",
      table.linkId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [Link.id],
      name: "CustomField_linkId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const CustomFieldResponse = pgTable(
  "CustomFieldResponse",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    data: jsonb().notNull(),
    viewId: uuid().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("CustomFieldResponse_viewId_key").using(
      "btree",
      table.viewId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.viewId],
      foreignColumns: [View.id],
      name: "CustomFieldResponse_viewId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const AgreementResponse = pgTable(
  "AgreementResponse",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    jti: text().notNull(),
    documentId: uuid().notNull(),
    documentVersionId: uuid().notNull(),
    viewId: uuid().notNull(),
    acceptedAt: utcTimestamp().notNull(),
    viewerEmail: text().notNull(),
    viewerName: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("AgreementResponse_documentId_createdAt_id_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    index("AgreementResponse_documentId_acceptedAt_id_idx").using(
      "btree",
      table.documentId.asc().nullsLast(),
      table.acceptedAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    uniqueIndex(
      "AgreementResponse_viewId_documentId_documentVersionId_key",
    ).using(
      "btree",
      table.viewId.asc().nullsLast(),
      table.documentId.asc().nullsLast(),
      table.documentVersionId.asc().nullsLast(),
    ),
    index("AgreementResponse_viewId_createdAt_id_idx").using(
      "btree",
      table.viewId.asc().nullsLast(),
      table.createdAt.desc().nullsFirst(),
      table.id.asc().nullsLast(),
    ),
    uniqueIndex("AgreementResponse_jti_key").using(
      "btree",
      table.jti.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.documentId],
      foreignColumns: [document.id],
      name: "AgreementResponse_documentId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [table.documentVersionId],
      foreignColumns: [DocumentVersion.id],
      name: "AgreementResponse_documentVersionId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [table.viewId],
      foreignColumns: [View.id],
      name: "AgreementResponse_viewId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const watermarkConfig = pgTable(
  "watermarkConfig",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    organizationId: uuid().notNull(),
    watermarkConfig: jsonb(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("watermarkConfig_organizationId_idx").using(
      "btree",
      table.organizationId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.organizationId],
      foreignColumns: [Organization.id],
      name: "watermarkConfig_organizationId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
