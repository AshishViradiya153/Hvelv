import type { ComparisonFeatureKey } from "@hvelv/stripe/catalog";

import type { PlanHighlight } from "@/features/billing/shared/plans/planUi.ts";

/** Exhaustive `PlanHighlight` → comparison-row map; keeps highlight targets in sync. */
const FEATURE_COMPARISON_ROWS = {
  linkNotify: [
    "linkNotify",
    "linkExpiry",
    "metaTitle",
    "metaDescription",
    "metaImage",
    "metaFavicon",
  ],
  emailAuthenticated: ["emailOtp"],
  linkSecure: [
    "watermarking",
    "screenshotProtection",
    "emailAllowList",
    "emailBlockList",
  ],
  linkRetarget: ["linkRetarget"],
  screenFencing: ["screenFencing"],
  oneClickNda: ["oneClickNda"],
  indexFile: ["indexFile"],
  collect: ["collect"],
  autoUnzip: ["autoUnzip"],
  viewerManagedUploads: ["viewerManagedUploads"],
  emailInvites: [
    "emailInvites",
    "emailInviteTemplates",
    "emailInviteCampaigns",
  ],
  docLinkDomain: ["docLinkDomain"],
  roomLinkDomain: ["roomLinkDomain"],
  linkSlug: ["linkSlug"],
  pauseWhenMuted: ["pauseWhenMuted"],
  disableSpeedChange: ["disableSpeedChange"],
  disableFastForward: ["disableFastForward"],
  trashRecovery: ["trashRecovery"],
  viewerLocation: ["viewerLocation"],
  documentSearch: ["documentSearch", "documentTextSearch"],
  fullAuditLogs: ["fullAuditLogs"],
  tasks: ["tasks"],
  qa: ["qa"],
  webhooks: ["integrations"],
  apiKeys: ["integrations"],
  dataroomGroups: ["dataroomGroups"],
  datarooms: ["datarooms"],
  duplicateDataroom: ["duplicateDataroom"],
  versionRestore: ["versionRestore"],
  personalSpace: ["personalStorage"],
  folders: ["folders"],
  tags: ["tags"],
  linkPresets: ["linkPresets"],
  documents: ["documents"],
  versions: ["versions"],
  uploadSize: ["uploadSize"],
} as const satisfies Record<PlanHighlight, ComparisonFeatureKey[]>;

function isPlanHighlight(
  value: PlanHighlight,
): value is keyof typeof FEATURE_COMPARISON_ROWS {
  return Object.hasOwn(FEATURE_COMPARISON_ROWS, value);
}

/** Comparison rows for a locked feature, so the sheet can point at its row. */
export function comparisonRowsFor(
  highlight: PlanHighlight | undefined,
): ComparisonFeatureKey[] | undefined {
  if (!highlight || !isPlanHighlight(highlight)) return undefined;
  return [...FEATURE_COMPARISON_ROWS[highlight]];
}
