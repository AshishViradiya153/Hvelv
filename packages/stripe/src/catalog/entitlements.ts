import type { PlanKey } from "./data.js";

/** Minimum plan used only to recommend an upgrade; access is driven by Stripe entitlements. */
export const FEATURE_MIN_PLAN = {
  linkNotify: "pro",
  emailAuthenticated: "pro",
  linkSecure: "business",
  linkRetarget: "business",
  screenFencing: "businessPlus",
  oneClickNda: "business",
  indexFile: "businessPlus",
  collect: "businessPlus",
  autoUnzip: "advanced",
  viewerManagedUploads: "advanced",
  emailInvites: "advanced",
  docLinkDomain: "pro",
  roomLinkDomain: "businessPlus",
  linkSlug: "pro",
  pauseWhenMuted: "pro",
  disableSpeedChange: "pro",
  disableFastForward: "pro",
  trashRecovery: "pro",
  viewerLocation: "pro",
  documentSearch: "pro",
  fullAuditLogs: "advanced",
  tasks: "advanced",
  qa: "advanced",
  webhooks: "businessPlus",
  apiKeys: "businessPlus",
  dataroomGroups: "businessPlus",
  datarooms: "business",
  duplicateDataroom: "advanced",
  versionRestore: "business",
  personalSpace: "businessPlus",
} as const satisfies Record<string, PlanKey>;

/** Add-on-only entitlement keys: never granted by a plan product. */
export const ADDON_ENTITLEMENT_KEYS = ["privateS3"] as const;
