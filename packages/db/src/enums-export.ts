import type {
  AnswerStatus as AnswerStatusPg,
  BoardItemRequestStatus as BoardItemRequestStatusPg,
  BoardItemSubmissionStatus as BoardItemSubmissionStatusPg,
  BrandKitAppearanceMode as BrandKitAppearanceModePg,
  BulkDownloadArchiveStatus as BulkDownloadArchiveStatusPg,
  ContentStatus as ContentStatusPg,
  CustomFieldType as CustomFieldTypePg,
  DataRoomBoardItemActionType as DataRoomBoardItemActionTypePg,
  DataRoomBoardItemStatus as DataRoomBoardItemStatusPg,
  DataroomContentLayout as DataroomContentLayoutPg,
  DocumentStorageType as DocumentStorageTypePg,
  InvitationLinkContext as InvitationLinkContextPg,
  InvitationRecipientStatus as InvitationRecipientStatusPg,
  InviteCampaignStatus as InviteCampaignStatusPg,
  InvitationDistributionMode as InviteDistributionPg,
  LinkAudienceType as LinkAudienceTypePg,
  LinkType as LinkTypePg,
  NewContentPolicyEnum as NewContentPolicyEnumPg,
  NodeReviewState as NodeReviewStatePg,
  NodeSpaceType as NodeSpaceTypePg,
  NodeType as NodeTypePg,
  NotificationCategory as NotificationCategoryPg,
  NotificationKind as NotificationKindPg,
  PageProcessingStatus as PageProcessingStatusPg,
  PermissionOwnerType as PermissionOwnerTypePg,
  PlanInterval as PlanIntervalPg,
  Plan as PlanPg,
  QuestionPriority as QuestionPriorityPg,
  QuestionStatus as QuestionStatusPg,
  StorageImportJobStatus as StorageImportJobStatusPg,
  SubStatus as SubStatusPg,
  ViewerManagePerm as ViewerManagePermPg,
  ViewOrientation as ViewOrientationPg,
  ViewType as ViewTypePg,
} from "../drizzle/schema/enums.js";
import {
  BRAND_KIT_APPEARANCE_MODE_VALUES,
  BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES,
  INVITATION_DISTRIBUTION_MODE_VALUES,
  INVITATION_LINK_CONTEXT_VALUES,
  INVITATION_RECIPIENT_STATUS_VALUES,
  INVITE_CAMPAIGN_STATUS_VALUES,
  LINK_AUDIENCE_TYPE_VALUES,
  QUESTION_PRIORITY_VALUES,
  QUESTION_STATUS_VALUES,
  SUB_STATUS_VALUES,
} from "./enumValues.js";

/** The three fixed roles stored on Member.role (the single source of authorization). */
export const MEMBER_ROLES = ["owner", "admin", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
/** Invitation.status is text + DB check constraint (organization.ts). */
export const INVITATION_STATUS_VALUES = [
  "pending",
  "accepted",
  "declined",
  "cancelled",
  "expired",
] as const;
export type InvitationStatus = (typeof INVITATION_STATUS_VALUES)[number];
export type AnswerStatus = (typeof AnswerStatusPg.enumValues)[number];
export type BoardItemRequestStatus =
  (typeof BoardItemRequestStatusPg.enumValues)[number];
export type BoardItemSubmissionStatus =
  (typeof BoardItemSubmissionStatusPg.enumValues)[number];
export type BrandKitAppearanceMode =
  (typeof BrandKitAppearanceModePg.enumValues)[number];
export type BulkDownloadArchiveStatus =
  (typeof BulkDownloadArchiveStatusPg.enumValues)[number];
export type ContentStatus = (typeof ContentStatusPg.enumValues)[number];
export type CustomFieldType = (typeof CustomFieldTypePg.enumValues)[number];
export type DataRoomBoardItemActionType =
  (typeof DataRoomBoardItemActionTypePg.enumValues)[number];
export type DataRoomBoardItemStatus =
  (typeof DataRoomBoardItemStatusPg.enumValues)[number];
export type DataroomContentLayout =
  (typeof DataroomContentLayoutPg.enumValues)[number];
export type DocumentStorageType =
  (typeof DocumentStorageTypePg.enumValues)[number];
export type InviteCampaignStatus =
  (typeof InviteCampaignStatusPg.enumValues)[number];
export type InvitationDistributionMode =
  (typeof InviteDistributionPg.enumValues)[number];
export type InvitationLinkContext =
  (typeof InvitationLinkContextPg.enumValues)[number];
export type InvitationRecipientStatus =
  (typeof InvitationRecipientStatusPg.enumValues)[number];
export type LinkAudienceType = (typeof LinkAudienceTypePg.enumValues)[number];
export type LinkType = (typeof LinkTypePg.enumValues)[number];
export type NewContentPolicy =
  (typeof NewContentPolicyEnumPg.enumValues)[number];
export type NodeReviewState = (typeof NodeReviewStatePg.enumValues)[number];
export type NodeSpaceType = (typeof NodeSpaceTypePg.enumValues)[number];
export type NodeType = (typeof NodeTypePg.enumValues)[number];
export type PageProcessingStatus =
  (typeof PageProcessingStatusPg.enumValues)[number];
export type PermissionOwnerType =
  (typeof PermissionOwnerTypePg.enumValues)[number];
export type Plan = (typeof PlanPg.enumValues)[number];
export type PlanInterval = (typeof PlanIntervalPg.enumValues)[number];
export type QuestionPriority = (typeof QuestionPriorityPg.enumValues)[number];
export type QuestionStatus = (typeof QuestionStatusPg.enumValues)[number];
export type StorageImportJobStatus =
  (typeof StorageImportJobStatusPg.enumValues)[number];
export type SubStatus = (typeof SubStatusPg.enumValues)[number];
export type ViewOrientation = (typeof ViewOrientationPg.enumValues)[number];
export type ViewType = (typeof ViewTypePg.enumValues)[number];
export type ViewerManagePerm = (typeof ViewerManagePermPg.enumValues)[number];
export type NotificationKind = (typeof NotificationKindPg.enumValues)[number];
export type NotificationCategory =
  (typeof NotificationCategoryPg.enumValues)[number];

export {
  BRAND_KIT_APPEARANCE_MODE_VALUES,
  BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES,
  INVITATION_DISTRIBUTION_MODE_VALUES,
  INVITATION_LINK_CONTEXT_VALUES,
  INVITATION_RECIPIENT_STATUS_VALUES,
  INVITE_CAMPAIGN_STATUS_VALUES,
  LINK_AUDIENCE_TYPE_VALUES,
  QUESTION_PRIORITY_VALUES,
  QUESTION_STATUS_VALUES,
  SUB_STATUS_VALUES,
};

/** Drift guards: plain value lists must match the pgEnum definitions exactly. */
type AssertValuesMatch<PgValues, PlainValues> = [PgValues] extends [PlainValues]
  ? [PlainValues] extends [PgValues]
    ? true
    : never
  : never;

const _subStatusValuesMatch: AssertValuesMatch<
  (typeof SubStatusPg.enumValues)[number],
  (typeof SUB_STATUS_VALUES)[number]
> = true;
const _recipientStatusValuesMatch: AssertValuesMatch<
  (typeof InvitationRecipientStatusPg.enumValues)[number],
  (typeof INVITATION_RECIPIENT_STATUS_VALUES)[number]
> = true;
const _campaignStatusValuesMatch: AssertValuesMatch<
  (typeof InviteCampaignStatusPg.enumValues)[number],
  (typeof INVITE_CAMPAIGN_STATUS_VALUES)[number]
> = true;
const _distributionModeValuesMatch: AssertValuesMatch<
  (typeof InviteDistributionPg.enumValues)[number],
  (typeof INVITATION_DISTRIBUTION_MODE_VALUES)[number]
> = true;
const _audienceTypeValuesMatch: AssertValuesMatch<
  (typeof LinkAudienceTypePg.enumValues)[number],
  (typeof LINK_AUDIENCE_TYPE_VALUES)[number]
> = true;
const _questionStatusValuesMatch: AssertValuesMatch<
  (typeof QuestionStatusPg.enumValues)[number],
  (typeof QUESTION_STATUS_VALUES)[number]
> = true;
const _questionPriorityValuesMatch: AssertValuesMatch<
  (typeof QuestionPriorityPg.enumValues)[number],
  (typeof QUESTION_PRIORITY_VALUES)[number]
> = true;
const _bulkDownloadStatusValuesMatch: AssertValuesMatch<
  (typeof BulkDownloadArchiveStatusPg.enumValues)[number],
  (typeof BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES)[number]
> = true;
const _appearanceModeValuesMatch: AssertValuesMatch<
  (typeof BrandKitAppearanceModePg.enumValues)[number],
  (typeof BRAND_KIT_APPEARANCE_MODE_VALUES)[number]
> = true;
const _linkContextValuesMatch: AssertValuesMatch<
  (typeof InvitationLinkContextPg.enumValues)[number],
  (typeof INVITATION_LINK_CONTEXT_VALUES)[number]
> = true;

export {
  _appearanceModeValuesMatch,
  _audienceTypeValuesMatch,
  _bulkDownloadStatusValuesMatch,
  _campaignStatusValuesMatch,
  _distributionModeValuesMatch,
  _linkContextValuesMatch,
  _questionPriorityValuesMatch,
  _questionStatusValuesMatch,
  _recipientStatusValuesMatch,
  _subStatusValuesMatch,
};
