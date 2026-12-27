/** Plain enum value lists mirroring the pgEnum definitions in
 * `../drizzle/schema/enums.ts`. Browser-safe (no drizzle runtime import);
 * drift against the pgEnums is caught by type assertions in enums-export.ts. */

export { SUB_STATUS_VALUES } from "@hvelv/shared/lib/subscriptionStatus";
export const INVITATION_RECIPIENT_STATUS_VALUES = [
  "PENDING",
  "SENT",
  "CLICKED",
  "VIEWED",
  "UPLOADED",
  "REVOKED",
  "EXPIRED",
] as const;
export const INVITE_CAMPAIGN_STATUS_VALUES = [
  "DRAFT",
  "SCHEDULED",
  "SENDING",
  "SENT",
  "PARTIAL_FAILURE",
  "CANCELLED",
] as const;
export const INVITATION_DISTRIBUTION_MODE_VALUES = [
  "SINGLE_LINK",
  "PER_RECIPIENT_LINK",
] as const;
export const LINK_AUDIENCE_TYPE_VALUES = ["GENERAL", "GROUP", "TEAM"] as const;
export const QUESTION_STATUS_VALUES = [
  "OPEN",
  "IN_PROGRESS",
  "ANSWERED",
  "CLOSED",
] as const;
export const QUESTION_PRIORITY_VALUES = [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
] as const;
export const BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES = [
  "QUEUED",
  "RUNNING",
  "CANCELLING",
  "CANCELLED",
  "COMPLETED",
  "FAILED",
  "EXPIRED",
  "REVOKED",
] as const;
export const BRAND_KIT_APPEARANCE_MODE_VALUES = [
  "LIGHT",
  "DARK",
  "SYSTEM",
] as const;
export const INVITATION_LINK_CONTEXT_VALUES = [
  "DOCUMENT",
  "DATAROOM",
  "FILE_REQUEST",
] as const;
