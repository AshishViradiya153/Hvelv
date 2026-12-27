import { defineRelations } from "drizzle-orm";

import * as schema from "./index.js";

export const relations = defineRelations(schema, (r) => ({
  ViewerGroup: {
    dataRoom: r.one.dataRoom({
      from: r.ViewerGroup.dataRoomId,
      to: r.dataRoom.id,
    }),
    Organization: r.one.Organization({
      from: r.ViewerGroup.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    Links: r.many.Link(),
    Views: r.many.View(),
    nodePermissions: r.many.nodePermission(),
    ViewerGroupMemberships: r.many.ViewerGroupMembership(),
  },
  dataRoom: {
    Organization: r.one.Organization({
      from: r.dataRoom.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.dataRoom.ownerId,
      to: r.User.id,
      optional: false,
    }),
    ViewerGroups: r.many.ViewerGroup(),
    dataRoomBoardSections: r.many.dataRoomBoardSection(),
    dataRoomBoardItems: r.many.dataRoomBoardItem(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
    dataRoomQuestions: r.many.dataRoomQuestion(),
    nodes: r.many.node(),
    Links: r.many.Link(),
    Views: r.many.View(),
  },
  Organization: {
    ViewerGroups: r.many.ViewerGroup(),
    OrgSubscriptions: r.one.OrgSubscription(),
    BillingCustomer: r.one.BillingCustomer(),
    BillingEntitlements: r.many.BillingEntitlement(),
    dataRooms: r.many.dataRoom(),
    BulkDownloadArchives: r.many.BulkDownloadArchive(),
    Domains: r.many.Domain(),
    documents: r.many.document(),
    nodes: r.many.node(),
    LinkInvitationCampaigns: r.many.LinkInvitationCampaign(),
    OrgInvitationSettings: r.many.OrgInvitationSettings(),
    watermarkConfigs: r.many.watermarkConfig(),
    LinkInvitationTemplates: r.many.LinkInvitationTemplate(),
    LinkPresets: r.many.LinkPreset(),
    BrandKits: r.many.BrandKit(),
    Links: r.many.Link(),
    Invitations: r.many.Invitation(),
    Tags: r.many.Tag(),
    OrgStorageCredentials: r.many.OrgStorageCredential(),
    storageImportJobs: r.many.storageImportJob(),
    storageImportedObjects: r.many.storageImportedObject(),
    Views: r.many.View(),
    Viewers: r.many.Viewer(),
    Members: r.many.Member(),
    WebhookEndpoints: r.many.WebhookEndpoint(),
    WebhookOutbox: r.many.WebhookOutbox(),
    WebhookDeliveries: r.many.WebhookDelivery(),
    ApiKeys: r.many.ApiKey(),
  },
  twoFactor: {
    User: r.one.User({
      from: r.twoFactor.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  User: {
    twoFactors: r.one.twoFactor(),
    Accounts: r.many.Account(),
    Passkeys: r.many.Passkey(),
    boardItemsCreatedByUserId: r.many.dataRoomBoardItem({
      alias: "dataRoomBoardItem_createdByUserId_User_id",
    }),
    dataRoomBoardItemAssignees: r.many.dataRoomBoardItemAssignee(),
    dataRoomBoardItemComments: r.many.dataRoomBoardItemComment(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
    dataRoomQuestions_assignedToId: r.many.dataRoomQuestion({
      alias: "dataRoomQuestion_assignedToId_User_id",
    }),
    questionsPublishedById: r.many.dataRoomQuestion({
      alias: "dataRoomQuestion_publishedById_User_id",
    }),
    dataRoomQuestions_userId: r.many.dataRoomQuestion({
      alias: "dataRoomQuestion_userId_User_id",
    }),
    dataRoomAnswers: r.many.dataRoomAnswer(),
    dataRooms: r.many.dataRoom(),
    DocumentVersions: r.many.DocumentVersion(),
    documents: r.many.document(),
    LinkInvitationCampaigns: r.many.LinkInvitationCampaign(),
    Invitations: r.many.Invitation(),
    UserPreferences: r.one.UserPreferences(),
    Members: r.many.Member(),
    Sessions: r.many.Session(),
  },
  Account: {
    User: r.one.User({
      from: r.Account.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  Passkey: {
    User: r.one.User({
      from: r.Passkey.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  OrgSubscription: {
    Organization: r.one.Organization({
      from: r.OrgSubscription.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  BillingCustomer: {
    Organization: r.one.Organization({
      from: r.BillingCustomer.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    BillingEntitlements: r.many.BillingEntitlement(),
  },
  BillingEntitlement: {
    Organization: r.one.Organization({
      from: r.BillingEntitlement.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    BillingCustomer: r.one.BillingCustomer({
      from: r.BillingEntitlement.stripeCustomerId,
      to: r.BillingCustomer.stripeCustomerId,
      optional: false,
    }),
  },
  dataRoomBoardSection: {
    dataRoom: r.one.dataRoom({
      from: r.dataRoomBoardSection.dataRoomId,
      to: r.dataRoom.id,
      optional: false,
    }),
    dataRoomBoardItems: r.many.dataRoomBoardItem(),
    dataRoomLinkBoardSections: r.many.dataRoomLinkBoardSection(),
  },
  dataRoomLinkBoardSection: {
    Link: r.one.Link({
      from: r.dataRoomLinkBoardSection.linkId,
      to: r.Link.id,
      optional: false,
    }),
    dataRoomBoardSection: r.one.dataRoomBoardSection({
      from: r.dataRoomLinkBoardSection.sectionId,
      to: r.dataRoomBoardSection.id,
      optional: false,
    }),
  },
  dataRoomBoardItem: {
    User_createdByUserId: r.one.User({
      from: r.dataRoomBoardItem.createdByUserId,
      to: r.User.id,
      alias: "dataRoomBoardItem_createdByUserId_User_id",
    }),
    dataRoom: r.one.dataRoom({
      from: r.dataRoomBoardItem.dataRoomId,
      to: r.dataRoom.id,
      optional: false,
    }),
    dataRoomBoardItem: r.one.dataRoomBoardItem({
      from: r.dataRoomBoardItem.parentItemId,
      to: r.dataRoomBoardItem.id,
      alias: "dataRoomBoardItem_parentItemId_dataRoomBoardItem_id",
    }),
    dataRoomBoardSection: r.one.dataRoomBoardSection({
      from: r.dataRoomBoardItem.sectionId,
      to: r.dataRoomBoardSection.id,
    }),
    dataRoomBoardItems: r.many.dataRoomBoardItem({
      alias: "dataRoomBoardItem_parentItemId_dataRoomBoardItem_id",
    }),
    dataRoomBoardItemActions: r.many.dataRoomBoardItemAction(),
    dataRoomBoardItemAssignees: r.many.dataRoomBoardItemAssignee(),
    dataRoomBoardItemComments: r.many.dataRoomBoardItemComment(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
  },
  dataRoomBoardItemAction: {
    document: r.one.document({
      from: r.dataRoomBoardItemAction.documentId,
      to: r.document.id,
    }),
    dataRoomBoardItem: r.one.dataRoomBoardItem({
      from: r.dataRoomBoardItemAction.itemId,
      to: r.dataRoomBoardItem.id,
      optional: false,
    }),
    uploadNode: r.one.node({
      from: r.dataRoomBoardItemAction.uploadNodeId,
      to: r.node.id,
    }),
  },
  document: {
    Organization: r.one.Organization({
      from: r.document.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.document.ownerId,
      to: r.User.id,
    }),
    Link: r.one.Link({
      from: r.document.sourceLinkId,
      to: r.Link.id,
      alias: "document_sourceLinkId_Link_id",
    }),
    Viewer: r.one.Viewer({
      from: r.document.uploadedByViewerId,
      to: r.Viewer.id,
    }),
    dataRoomBoardItemActions: r.many.dataRoomBoardItemAction(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
    dataRoomQuestions: r.many.dataRoomQuestion(),
    nodes: r.many.node(),
    DocumentVersions: r.many.DocumentVersion(),
    storageImportedObjects: r.many.storageImportedObject(),
    AgreementResponses: r.many.AgreementResponse(),
    LinkPresets: r.many.LinkPreset(),
    Links_agreementDocumentId: r.many.Link({
      alias: "Link_agreementDocumentId_document_id",
    }),
    Links_documentId: r.many.Link({
      alias: "Link_documentId_document_id",
    }),
    Views: r.many.View(),
  },
  dataRoomBoardItemAssignee: {
    dataRoomBoardItem: r.one.dataRoomBoardItem({
      from: r.dataRoomBoardItemAssignee.itemId,
      to: r.dataRoomBoardItem.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.dataRoomBoardItemAssignee.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  dataRoomBoardItemComment: {
    dataRoomBoardItem: r.one.dataRoomBoardItem({
      from: r.dataRoomBoardItemComment.itemId,
      to: r.dataRoomBoardItem.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.dataRoomBoardItemComment.userId,
      to: r.User.id,
    }),
  },
  dataRoomBoardItemSubmission: {
    dataRoomBoardItem: r.one.dataRoomBoardItem({
      from: r.dataRoomBoardItemSubmission.itemId,
      to: r.dataRoomBoardItem.id,
      optional: false,
    }),
    dataRoom: r.one.dataRoom({
      from: r.dataRoomBoardItemSubmission.dataRoomId,
      to: r.dataRoom.id,
      optional: false,
    }),
    document: r.one.document({
      from: r.dataRoomBoardItemSubmission.documentId,
      to: r.document.id,
      optional: false,
    }),
    Link: r.one.Link({
      from: r.dataRoomBoardItemSubmission.linkId,
      to: r.Link.id,
      optional: false,
    }),
    Viewer: r.one.Viewer({
      from: r.dataRoomBoardItemSubmission.viewerId,
      to: r.Viewer.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.dataRoomBoardItemSubmission.reviewedByUserId,
      to: r.User.id,
    }),
    supersededBy: r.one.dataRoomBoardItemSubmission({
      from: r.dataRoomBoardItemSubmission.supersededBySubmissionId,
      to: r.dataRoomBoardItemSubmission.id,
      alias:
        "dataRoomBoardItemSubmission_supersededBySubmissionId_dataRoomBoardItemSubmission_id",
    }),
  },
  dataRoomQuestion: {
    User_assignedToId: r.one.User({
      from: r.dataRoomQuestion.assignedToId,
      to: r.User.id,
      alias: "dataRoomQuestion_assignedToId_User_id",
    }),
    dataRoom: r.one.dataRoom({
      from: r.dataRoomQuestion.dataRoomId,
      to: r.dataRoom.id,
      optional: false,
    }),
    document: r.one.document({
      from: r.dataRoomQuestion.documentId,
      to: r.document.id,
    }),
    node: r.one.node({
      from: r.dataRoomQuestion.nodeId,
      to: r.node.id,
    }),
    User_publishedById: r.one.User({
      from: r.dataRoomQuestion.publishedById,
      to: r.User.id,
      alias: "dataRoomQuestion_publishedById_User_id",
    }),
    User_userId: r.one.User({
      from: r.dataRoomQuestion.userId,
      to: r.User.id,
      alias: "dataRoomQuestion_userId_User_id",
    }),
    Viewer: r.one.Viewer({
      from: r.dataRoomQuestion.viewerId,
      to: r.Viewer.id,
    }),
    dataRoomAnswers: r.many.dataRoomAnswer(),
  },
  Viewer: {
    Organization: r.one.Organization({
      from: r.Viewer.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    dataRoomQuestions: r.many.dataRoomQuestion(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
    documents: r.many.document(),
    LinkInvitationRecipients: r.many.LinkInvitationRecipient(),
    Views: r.many.View(),
    ViewerGroupMemberships: r.many.ViewerGroupMembership(),
  },
  dataRoomAnswer: {
    dataRoomQuestion: r.one.dataRoomQuestion({
      from: r.dataRoomAnswer.questionId,
      to: r.dataRoomQuestion.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.dataRoomAnswer.userId,
      to: r.User.id,
    }),
  },
  BulkDownloadArchive: {
    Organization: r.one.Organization({
      from: r.BulkDownloadArchive.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  storageImportJob: {
    Organization: r.one.Organization({
      from: r.storageImportJob.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.storageImportJob.createdById,
      to: r.User.id,
    }),
  },
  storageImportedObject: {
    Organization: r.one.Organization({
      from: r.storageImportedObject.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    document: r.one.document({
      from: r.storageImportedObject.documentId,
      to: r.document.id,
      optional: false,
    }),
  },
  node: {
    Organization: r.one.Organization({
      from: r.node.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    dataRoom: r.one.dataRoom({
      from: r.node.dataRoomId,
      to: r.dataRoom.id,
    }),
    document: r.one.document({
      from: r.node.documentId,
      to: r.document.id,
    }),
    DocumentVersion: r.one.DocumentVersion({
      from: r.node.documentVersionId,
      to: r.DocumentVersion.id,
    }),
    Viewer: r.one.Viewer({
      from: r.node.uploadedByViewerId,
      to: r.Viewer.id,
    }),
    parent: r.one.node({
      from: r.node.parentId,
      to: r.node.id,
      alias: "node_parentId_node_id",
    }),
    children: r.many.node({
      alias: "node_parentId_node_id",
    }),
    tags: r.many.nodeTag(),
    permissions: r.many.nodePermission(),
  },
  nodeTag: {
    node: r.one.node({
      from: r.nodeTag.nodeId,
      to: r.node.id,
      optional: false,
    }),
    Tag: r.one.Tag({
      from: r.nodeTag.tagId,
      to: r.Tag.id,
      optional: false,
    }),
  },
  nodePermission: {
    Link: r.one.Link({
      from: r.nodePermission.linkId,
      to: r.Link.id,
    }),
    ViewerGroup: r.one.ViewerGroup({
      from: r.nodePermission.groupId,
      to: r.ViewerGroup.id,
    }),
    node: r.one.node({
      from: r.nodePermission.nodeId,
      to: r.node.id,
      optional: false,
    }),
  },
  page: {
    DocumentVersion: r.one.DocumentVersion({
      from: r.page.documentVersionId,
      to: r.DocumentVersion.id,
      optional: false,
    }),
  },
  DocumentVersion: {
    User: r.one.User({
      from: r.DocumentVersion.createdById,
      to: r.User.id,
    }),
    document: r.one.document({
      from: r.DocumentVersion.documentId,
      to: r.document.id,
      optional: false,
    }),
    pages: r.many.page(),
    AgreementResponses: r.many.AgreementResponse(),
  },
  Domain: {
    Organization: r.one.Organization({
      from: r.Domain.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    Links: r.many.Link(),
  },
  Link: {
    document_agreementDocumentId: r.one.document({
      from: r.Link.agreementDocumentId,
      to: r.document.id,
      alias: "Link_agreementDocumentId_document_id",
    }),
    dataRoom: r.one.dataRoom({
      from: r.Link.dataRoomId,
      to: r.dataRoom.id,
    }),
    document_documentId: r.one.document({
      from: r.Link.documentId,
      to: r.document.id,
      alias: "Link_documentId_document_id",
    }),
    Domain: r.one.Domain({
      from: r.Link.domainId,
      to: r.Domain.id,
    }),
    fileRequestDataRoomNode: r.one.node({
      from: r.Link.fileRequestDataRoomNodeId,
      to: r.node.id,
      alias: "Link_fileRequestDataRoomNodeId_node_id",
    }),
    fileRequestNode: r.one.node({
      from: r.Link.fileRequestNodeId,
      to: r.node.id,
      alias: "Link_fileRequestNodeId_node_id",
    }),
    ViewerGroup: r.one.ViewerGroup({
      from: r.Link.groupId,
      to: r.ViewerGroup.id,
    }),
    Organization: r.one.Organization({
      from: r.Link.organizationId,
      to: r.Organization.id,
    }),
    Link_parentLinkId: r.one.Link({
      from: r.Link.parentLinkId,
      to: r.Link.id,
      alias: "Link_parentLinkId_Link_id",
    }),
    watermarkConfig: r.one.watermarkConfig({
      from: r.Link.watermarkConfigId,
      to: r.watermarkConfig.id,
    }),
    BrandKit: r.one.BrandKit({
      from: r.Link.brandKitId,
      to: r.BrandKit.id,
    }),
    documents: r.many.document({
      alias: "document_sourceLinkId_Link_id",
    }),
    LinkInvitationCampaigns: r.many.LinkInvitationCampaign(),
    LinkInvitationRecipients: r.many.LinkInvitationRecipient(),
    CustomFields: r.many.CustomField(),
    Links_parentLinkId: r.many.Link({
      alias: "Link_parentLinkId_Link_id",
    }),
    LinkTags: r.many.LinkTag(),
    Views: r.many.View(),
    nodePermissions: r.many.nodePermission(),
    dataRoomBoardItemSubmissions: r.many.dataRoomBoardItemSubmission(),
    dataRoomLinkBoardSections: r.many.dataRoomLinkBoardSection(),
  },
  LinkInvitationCampaign: {
    Link: r.one.Link({
      from: r.LinkInvitationCampaign.linkId,
      to: r.Link.id,
      optional: false,
    }),
    Organization: r.one.Organization({
      from: r.LinkInvitationCampaign.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.LinkInvitationCampaign.sentByUserId,
      to: r.User.id,
    }),
    LinkInvitationTemplate: r.one.LinkInvitationTemplate({
      from: r.LinkInvitationCampaign.templateId,
      to: r.LinkInvitationTemplate.id,
    }),
    LinkInvitationRecipients: r.many.LinkInvitationRecipient(),
  },
  LinkInvitationTemplate: {
    Organization: r.one.Organization({
      from: r.LinkInvitationTemplate.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    LinkInvitationCampaigns: r.many.LinkInvitationCampaign(),
  },
  LinkInvitationRecipient: {
    LinkInvitationCampaign: r.one.LinkInvitationCampaign({
      from: r.LinkInvitationRecipient.campaignId,
      to: r.LinkInvitationCampaign.id,
      optional: false,
    }),
    Link: r.one.Link({
      from: r.LinkInvitationRecipient.childLinkId,
      to: r.Link.id,
    }),
    Viewer: r.one.Viewer({
      from: r.LinkInvitationRecipient.viewerId,
      to: r.Viewer.id,
    }),
  },
  OrgInvitationSettings: {
    Organization: r.one.Organization({
      from: r.OrgInvitationSettings.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  watermarkConfig: {
    Organization: r.one.Organization({
      from: r.watermarkConfig.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    LinkPresets: r.many.LinkPreset(),
    Links: r.many.Link(),
  },
  CustomField: {
    Link: r.one.Link({
      from: r.CustomField.linkId,
      to: r.Link.id,
      optional: false,
    }),
  },
  CustomFieldResponse: {
    View: r.one.View({
      from: r.CustomFieldResponse.viewId,
      to: r.View.id,
      optional: false,
    }),
  },
  View: {
    dataRoom: r.one.dataRoom({
      from: r.View.dataRoomId,
      to: r.dataRoom.id,
    }),
    document: r.one.document({
      from: r.View.documentId,
      to: r.document.id,
    }),
    ViewerGroup: r.one.ViewerGroup({
      from: r.View.groupId,
      to: r.ViewerGroup.id,
    }),
    Link: r.one.Link({
      from: r.View.linkId,
      to: r.Link.id,
    }),
    Organization: r.one.Organization({
      from: r.View.organizationId,
      to: r.Organization.id,
    }),
    Viewer: r.one.Viewer({
      from: r.View.viewerId,
      to: r.Viewer.id,
    }),
    CustomFieldResponses: r.many.CustomFieldResponse(),
    AgreementResponses: r.many.AgreementResponse(),
  },
  AgreementResponse: {
    document: r.one.document({
      from: r.AgreementResponse.documentId,
      to: r.document.id,
      optional: false,
    }),
    DocumentVersion: r.one.DocumentVersion({
      from: r.AgreementResponse.documentVersionId,
      to: r.DocumentVersion.id,
      optional: false,
    }),
    View: r.one.View({
      from: r.AgreementResponse.viewId,
      to: r.View.id,
      optional: false,
    }),
  },
  BrandKit: {
    Organization: r.one.Organization({
      from: r.BrandKit.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    Links: r.many.Link(),
    LinkPresets: r.many.LinkPreset(),
  },
  LinkPreset: {
    Organization: r.one.Organization({
      from: r.LinkPreset.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    document: r.one.document({
      from: r.LinkPreset.agreementDocumentId,
      to: r.document.id,
    }),
    watermarkConfig: r.one.watermarkConfig({
      from: r.LinkPreset.watermarkConfigId,
      to: r.watermarkConfig.id,
    }),
    BrandKit: r.one.BrandKit({
      from: r.LinkPreset.brandKitId,
      to: r.BrandKit.id,
    }),
    presetTags: r.many.LinkPresetTag(),
  },
  Invitation: {
    User: r.one.User({
      from: r.Invitation.inviterId,
      to: r.User.id,
      optional: false,
    }),
    Organization: r.one.Organization({
      from: r.Invitation.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  Tag: {
    Organization: r.one.Organization({
      from: r.Tag.organizationId,
      to: r.Organization.id,
    }),
    LinkTags: r.many.LinkTag(),
    presetTags: r.many.LinkPresetTag(),
    nodeTags: r.many.nodeTag(),
  },
  LinkTag: {
    Link: r.one.Link({
      from: r.LinkTag.linkId,
      to: r.Link.id,
      optional: false,
    }),
    Tag: r.one.Tag({
      from: r.LinkTag.tagId,
      to: r.Tag.id,
      optional: false,
    }),
  },
  LinkPresetTag: {
    LinkPreset: r.one.LinkPreset({
      from: r.LinkPresetTag.linkPresetId,
      to: r.LinkPreset.id,
      optional: false,
    }),
    Tag: r.one.Tag({
      from: r.LinkPresetTag.tagId,
      to: r.Tag.id,
      optional: false,
    }),
  },
  UserPreferences: {
    User: r.one.User({
      from: r.UserPreferences.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  OrgStorageCredential: {
    Organization: r.one.Organization({
      from: r.OrgStorageCredential.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  Member: {
    Organization: r.one.Organization({
      from: r.Member.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    User: r.one.User({
      from: r.Member.userId,
      to: r.User.id,
      optional: false,
    }),
  },
  WebhookEndpoint: {
    Organization: r.one.Organization({
      from: r.WebhookEndpoint.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  WebhookOutbox: {
    Organization: r.one.Organization({
      from: r.WebhookOutbox.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  WebhookDelivery: {
    Organization: r.one.Organization({
      from: r.WebhookDelivery.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
    WebhookEndpoint: r.one.WebhookEndpoint({
      from: r.WebhookDelivery.webhookId,
      to: r.WebhookEndpoint.id,
      optional: false,
    }),
    deliveryAttempts: r.many.WebhookDeliveryAttempt(),
  },
  WebhookDeliveryAttempt: {
    WebhookDelivery: r.one.WebhookDelivery({
      from: r.WebhookDeliveryAttempt.deliveryId,
      to: r.WebhookDelivery.id,
      optional: false,
    }),
    Organization: r.one.Organization({
      from: r.WebhookDeliveryAttempt.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  ApiKey: {
    Organization: r.one.Organization({
      from: r.ApiKey.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  ApiKeyAudit: {
    Organization: r.one.Organization({
      from: r.ApiKeyAudit.organizationId,
      to: r.Organization.id,
      optional: false,
    }),
  },
  ViewerGroupMembership: {
    ViewerGroup: r.one.ViewerGroup({
      from: r.ViewerGroupMembership.groupId,
      to: r.ViewerGroup.id,
      optional: false,
    }),
    Viewer: r.one.Viewer({
      from: r.ViewerGroupMembership.viewerId,
      to: r.Viewer.id,
      optional: false,
    }),
  },
  Session: {
    User: r.one.User({
      from: r.Session.userId,
      to: r.User.id,
      optional: false,
    }),
  },
}));
