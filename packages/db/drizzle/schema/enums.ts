import { pgEnum } from "drizzle-orm/pg-core";

import { SUB_STATUS_VALUES } from "@hvelv/shared/lib/subscriptionStatus";

export const AnswerStatus = pgEnum("AnswerStatus", ["DRAFT", "PUBLISHED"]);
export const BulkDownloadArchiveStatus = pgEnum("BulkDownloadArchiveStatus", [
  "QUEUED",
  "RUNNING",
  "CANCELLING",
  "CANCELLED",
  "COMPLETED",
  "FAILED",
  "EXPIRED",
  "REVOKED",
]);
export const CustomFieldType = pgEnum("CustomFieldType", [
  "SHORT_TEXT",
  "LONG_TEXT",
  "NUMBER",
  "PHONE_NUMBER",
  "URL",
  "CHECKBOX",
  "SELECT",
  "MULTI_SELECT",
]);
export const DataRoomBoardItemActionType = pgEnum(
  "DataRoomBoardItemActionType",
  ["LINK", "FILE_DOWNLOAD", "FILE_UPLOAD"],
);
export const DataRoomBoardItemStatus = pgEnum("DataRoomBoardItemStatus", [
  "OPEN",
  "IN_PROGRESS",
  "COMPLETE",
  "CANCELLED",
]);
export const BoardItemRequestStatus = pgEnum("BoardItemRequestStatus", [
  "REQUESTED",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "WAIVED",
  "CANCELLED",
]);
export const BoardItemSubmissionStatus = pgEnum("BoardItemSubmissionStatus", [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "SUPERSEDED",
]);
export const NewContentPolicyEnum = pgEnum(
  "DataroomNewContentPermissionPolicy",
  ["EXCLUDE", "AUTO_INCLUDE", "APPROVE_EACH"],
);
export const DataroomContentLayout = pgEnum("DataroomContentLayout", [
  "TABLE",
  "LIST",
  "GALLERY",
]);
export const BrandKitAppearanceMode = pgEnum("BrandKitAppearanceMode", [
  "LIGHT",
  "DARK",
  "SYSTEM",
]);
export const DocumentStorageType = pgEnum("DocumentStorageType", [
  "S3_PATH",
  "EXTERNAL",
]);
export const LinkAudienceType = pgEnum("LinkAudienceType", [
  "GENERAL",
  "GROUP",
  "TEAM",
]);
export const InviteCampaignStatus = pgEnum("LinkInvitationCampaignStatus", [
  "DRAFT",
  "SCHEDULED",
  "SENDING",
  "SENT",
  "PARTIAL_FAILURE",
  "CANCELLED",
]);
export const InvitationDistributionMode = pgEnum(
  "LinkInvitationDistributionMode",
  ["SINGLE_LINK", "PER_RECIPIENT_LINK"],
);
export const InvitationLinkContext = pgEnum("LinkInvitationLinkTypeContext", [
  "DOCUMENT",
  "DATAROOM",
  "FILE_REQUEST",
]);
export const InvitationRecipientStatus = pgEnum(
  "LinkInvitationRecipientStatus",
  ["PENDING", "SENT", "CLICKED", "VIEWED", "UPLOADED", "REVOKED", "EXPIRED"],
);
export const LinkType = pgEnum("LinkType", [
  "DOCUMENT_LINK",
  "DOCUMENT_PERSONAL_LINK",
  "DATAROOM_LINK",
  "FILE_REQUEST_LINK",
]);
/** Collect-link viewer manage actions (replace XOR version; delete optional). */
export const ViewerManagePerm = pgEnum("ViewerManagePerm", [
  "replace",
  "version",
  "delete",
]);
export const PageProcessingStatus = pgEnum("PageProcessingStatus", [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);
export const PermissionOwnerType = pgEnum("PermissionOwnerType", [
  "GROUP",
  "LINK",
]);
export const NodeType = pgEnum("NodeType", ["FOLDER", "DOCUMENT", "SECTION"]);
/** A visitor's upload awaiting the team: first upload, or a later change. */
export const NodeReviewState = pgEnum("NodeReviewState", ["NEW", "UPDATED"]);
export const NodeSpaceType = pgEnum("NodeSpaceType", [
  "LIBRARY",
  "DATAROOM",
  "PERSONAL",
]);
export const Plan = pgEnum("Plan", [
  "personal",
  "pro",
  "business",
  "businessPlus",
  "advanced",
]);
export const PlanInterval = pgEnum("PlanInterval", ["month", "year"]);
export const QuestionPriority = pgEnum("QuestionPriority", [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
]);
export const QuestionStatus = pgEnum("QuestionStatus", [
  "OPEN",
  "IN_PROGRESS",
  "ANSWERED",
  "CLOSED",
]);
export const SubStatus = pgEnum("SubStatus", SUB_STATUS_VALUES);
export const ViewOrientation = pgEnum("ViewOrientation", [
  "HORIZONTAL",
  "VERTICAL",
]);
export const ViewType = pgEnum("ViewType", [
  "DOCUMENT_VIEW",
  "DOCUMENT_PERSONAL_VIEW",
  "DATAROOM_VIEW",
  "FILE_REQUEST_VIEW",
]);
export const ContentStatus = pgEnum("contentStatus", ["active", "trashed"]);
export const StorageImportJobStatus = pgEnum("StorageImportJobStatus", [
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);
export const NotificationKind = pgEnum("NotificationKind", [
  "VIEW_DOCUMENT",
  "VIEW_DATAROOM",
  "DOWNLOAD",
  "QUESTION_ASKED",
  "QUESTION_ANSWERED",
  "QUESTION_ASSIGNED",
  "QUESTION_STATUS",
  "TASK_ASSIGNED",
  "TASK_COMMENTED",
  "TASK_STATUS",
  "TASK_DUE",
  "TASK_OVERDUE",
  "SUBMISSION_RECEIVED",
  "SUBMISSION_APPROVED",
  "SUBMISSION_REJECTED",
  "AGREEMENT_ACCEPTED",
  "MEMBER_JOINED",
  "MEMBER_ROLE_CHANGED",
  "CAMPAIGN_DONE",
  "LINK_EXPIRING",
  "FILE_UPLOADED",
  "UPLOAD_BATCH_DONE",
  "TRIAL_ENDING",
  "TRIAL_ENDED",
  "SUBSCRIPTION_CHANGED",
  "SEAT_LIMIT",
  "ONBOARDING_NUDGE",
  "BULK_READY",
  "BULK_FAILED",
  "DOMAIN_INVALID",
  "WEBHOOK_DISABLED",
  "ROOM_MEMBER_ADDED",
  "ROOM_MEMBER_REMOVED",
  "LINK_DISABLED",
  "LINK_EXPIRED",
  "INVITE_BOUNCED",
  "SECURITY_ALERT",
  "ROOM_ARCHIVED",
  "ROOM_UNARCHIVED",
  "AUDIT_EVENT",
  "WEBHOOK_FAILURE",
  "DOCUMENT_STORAGE_LIMIT",
  "DOCUMENT_PROCESSING_FAILED",
  "DOMAIN_VERIFIED",
  "PAYMENT_FAILED",
]);
export const NotificationCategory = pgEnum("NotificationCategory", [
  "VIEWS",
  "QA_TASKS",
  "AGREEMENTS",
  "SHARING",
  "UPLOADS",
  "BILLING",
  "SYSTEM",
]);
