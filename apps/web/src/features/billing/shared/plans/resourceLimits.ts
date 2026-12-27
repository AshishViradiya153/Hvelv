import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { sourceMessageText, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { PLAN_ORDER, type PlanKey } from "@hvelv/stripe/catalog";

import type { PlanFeature } from "@/features/billing/shared/plans/planUi.ts";

export type ResourceLimit = number | null;

export type PlanMaybe = PlanKey | null | undefined;

const GiB = 1024 * 1024 * 1024;

type PlanCaps = {
  folders: ResourceLimit;
  tags: ResourceLimit;
  linkPresets: ResourceLimit;
  documents: ResourceLimit;
  datarooms: ResourceLimit;
  versionsPerFile: ResourceLimit;
  maxUploadBytes: number;
  nestedFolders: boolean;
};

export type PlanResource =
  "folders" | "tags" | "linkPresets" | "documents" | "datarooms";

export type PlanHighlight =
  PlanResource | "versions" | "uploadSize" | PlanFeature;

const PLAN_LIMITS = {
  personal: {
    folders: 50,
    tags: 25,
    linkPresets: 25,
    documents: 300,
    datarooms: 0,
    versionsPerFile: 5,
    maxUploadBytes: 2 * GiB,
    nestedFolders: false,
  },
  pro: {
    folders: null,
    tags: null,
    linkPresets: null,
    documents: 1000,
    datarooms: 0,
    versionsPerFile: 25,
    maxUploadBytes: 10 * GiB,
    nestedFolders: true,
  },
  business: {
    folders: null,
    tags: null,
    linkPresets: null,
    documents: 1500,
    datarooms: 50,
    versionsPerFile: 50,
    maxUploadBytes: 10 * GiB,
    nestedFolders: true,
  },
  businessPlus: {
    folders: null,
    tags: null,
    linkPresets: null,
    documents: 3500,
    datarooms: null,
    versionsPerFile: null,
    maxUploadBytes: 15 * GiB,
    nestedFolders: true,
  },
  advanced: {
    folders: null,
    tags: null,
    linkPresets: null,
    documents: 4500,
    datarooms: null,
    versionsPerFile: null,
    maxUploadBytes: 25 * GiB,
    nestedFolders: true,
  },
} as const satisfies Record<PlanKey, PlanCaps>;

export function planLimits(planKey: PlanKey): PlanCaps {
  return PLAN_LIMITS[planKey];
}

export function resourceLimit(
  planKey: PlanMaybe,
  resource: PlanResource,
  subReady: boolean,
): ResourceLimit {
  if (!subReady) return null;
  if (planKey == null) return 0;
  return planLimits(planKey)[resource];
}

export function canUploadFolders(planKey: PlanMaybe): boolean {
  if (planKey == null) return false;
  return planLimits(planKey).nestedFolders;
}

/** Lowest plan whose caps allow folder uploads; drives the upgrade copy. */
export function minPlanForFolderUploads(): PlanKey {
  return PLAN_ORDER.find((key) => planLimits(key).nestedFolders) ?? "advanced";
}

export function atCapacity(limit: ResourceLimit, count: number): boolean {
  if (limit == null) return false;
  if (!Number.isFinite(count)) return true;
  return Math.max(0, count) >= limit;
}

/** Fail closed: no usable plan is 0, never `null` (which means unlimited to callers). */
export function maxUploadBytes(planKey: PlanMaybe): number {
  if (planKey == null) return 0;
  return planLimits(planKey).maxUploadBytes;
}

export function versionsPerFileLimit(planKey: PlanMaybe): ResourceLimit {
  if (planKey == null) return 0;
  return planLimits(planKey).versionsPerFile;
}

/** The pool a document cap is charged against; the message must name it. */
export type DocumentLimitScope = "library" | "dataroom";

function renderMessage(
  translate: MsgTr | undefined,
  descriptor: MessageDescriptor,
  values?: Record<string, unknown>,
): string {
  return translate
    ? translate(descriptor, values)
    : sourceMessageText(descriptor, values);
}

export function documentLimitMessage(
  cap: number,
  scope: DocumentLimitScope,
  upgradeAction?: string | undefined,
  translate?: MsgTr | undefined,
): string {
  const poolDescriptor =
    scope === "dataroom" ? msg`this dataroom` : msg`your document library`;
  const pool = renderMessage(translate, poolDescriptor);
  const action =
    upgradeAction ?? renderMessage(translate, msg`add more documents`);
  return renderMessage(
    translate,
    msg`Document limit reached (${cap}) for ${pool}. Upgrade to ${action}.`,
    {
      cap,
      pool,
      action,
    },
  );
}

/** A plan-less org has no ceiling: "limit reached (0)" would be a lie. */
export function documentPlanRequiredMessage(
  action?: string | undefined,
  translate?: MsgTr | undefined,
): string {
  const actionText =
    action ?? renderMessage(translate, msg`add more documents`);
  return renderMessage(
    translate,
    msg`Adding documents requires an active plan or trial. Start a trial to ${actionText}.`,
    { actionText },
  );
}
