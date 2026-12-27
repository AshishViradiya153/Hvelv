const ZERO_WIDTH_SPACE = "\u200B";

/** Neutralizes `[[...]]` in untrusted prose so values can't forge ref tokens. */
export function plainBodyText(text: string): string {
  let out = text;
  while (out.includes("[[")) {
    out = out.replace(/\[\[/g, `[${ZERO_WIDTH_SPACE}[`);
  }
  while (out.includes("]]")) {
    out = out.replace(/\]\]/g, `]${ZERO_WIDTH_SPACE}]`);
  }
  return out;
}

/** Notification bodies are stored as message keys + values, never prose. */
const NOTIFICATION_BODY_KEYS = [
  "trialEnding",
  "trialEnded",
  "activated",
  "planChanged",
  "cancelScheduled",
  "ended",
  "paymentRecovered",
  "accessDenied",
  "seatLimit",
  "questionAsked",
  "questionAnswered",
  "questionStatus",
  "questionAssigned",
  "submissionReceived",
  "submissionApproved",
  "submissionRejected",
  "taskAssigned",
  "taskCommented",
  "taskMentioned",
  "taskDue",
  "taskOverdue",
  "taskStatus",
  "passkeyAdded",
  "passkeyRemoved",
  "twoFactorEnabled",
  "twoFactorDisabled",
  "twoFactorBackupCodesRegenerated",
  "twoFactorRecoveryIssued",
  "twoFactorResetByRecovery",
  "apiKeyMemberRemoved",
  "apiKeyMemberDemoted",
  "apiKeyCreated",
  "apiKeyAccessChanged",
  "apiKeyRevoked",
  "securityEventAdmin",
  "onboardingCreateLink",
  "onboardingInvite",
  "onboardingShareLink",
  "fileUploadedSingle",
  "fileUpdatedSingle",
  "fileDeletedSingle",
  "fileUploadedBatch",
  "fileUpdatedBatch",
  "fileDeletedBatch",
  "fileUploadedSinglePending",
  "fileUpdatedSinglePending",
  "fileUploadedBatchPending",
  "fileUpdatedBatchPending",
  "inviteBounced",
  "memberRoleChanged",
  "memberJoined",
  "memberRemoved",
  "roomMemberAdded",
  "roomMemberRemoved",
  "roomAccessLostYou",
  "roomAccessRegainedYou",
  "roomAccessLostMember",
  "roomAccessRegainedMember",
  "roomArchived",
  "roomRestored",
  "documentRestoredVersion",
  "deadLettered",
  "deadLetteredEvents",
  "domainInvalid",
  "domainRemoved",
  "linkDeactivated",
  "linkArchived",
  "linkRevoked",
  "linkExpiringToday",
  "linkExpiring",
  "linkExpired",
  "contentViewed",
  "contentDownloaded",
  "collectOpened",
  "agreementAccepted",
  "agreementAcceptedRoom",
  // Data-only bodies (encoded so stored text can never false-decode)
  "bulkExportReady",
  "bulkExportFailed",
  "webhookDisabledBody",
  "campaignDone",
  "documentStorageLimit",
  "documentProcessingFailed",
  "domainVerified",
  "paymentFailed",
] as const;

export type NotificationBodyKey = (typeof NOTIFICATION_BODY_KEYS)[number];

export function encodeBody(
  key: NotificationBodyKey,
  values: Record<string, string | number>,
): string {
  return `i18n:${key}:${encodeURIComponent(JSON.stringify(values))}`;
}

export function decodeBody(raw: string | null | undefined): {
  key: NotificationBodyKey;
  values: Record<string, string | number>;
} | null {
  if (!raw?.startsWith("i18n:")) return null;
  const parts = raw.split(":");
  if (parts.length !== 3) return null;
  const [prefix, key, encoded] = parts;
  if (prefix !== "i18n" || !key || !encoded) return null;
  if (!NOTIFICATION_BODY_KEYS.includes(key as NotificationBodyKey)) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(encoded));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const values = parsed as Record<string, unknown>;
    for (const value of Object.values(values)) {
      if (
        typeof value !== "string" &&
        (typeof value !== "number" || !Number.isFinite(value))
      ) {
        return null;
      }
    }
    return {
      key: key as NotificationBodyKey,
      values: values as Record<string, string | number>,
    };
  } catch {
    return null;
  }
}
