import {
  getPlanCatalog,
  PLAN_ORDER,
  PLAN_RANK,
  planAtLeast,
  plansAtLeast,
  recommendedPlanForPath,
  type BillingCurrency,
  type BillingInterval,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe/catalog";

import {
  planLimits,
  type PlanMaybe,
  type ResourceLimit,
} from "@/features/billing/shared/plans/resourceLimits.ts";
import type {
  PlanIntent,
  PlanSelection,
  SubView,
} from "@/features/billing/shared/types";
import { getQueryClient } from "@/lib/query/client";

export {
  FEATURE_MIN_PLAN,
  type PlanFeature,
} from "@/features/billing/shared/entitlements.ts";
export { upgradePlanMsg } from "@/features/billing/shared/planNameMsgs.ts";

export type PlanCols = 2 | 3 | 4;

type RecCtx = {
  showRec: boolean;
  productPath: "document" | "dataroom";
  recPlanKey?: PlanKey | undefined;
};

export const COMPACT_PICKER = {
  density: "compact",
  savingsPlacement: "below",
} as const;

export const PLAN_TEXT_LINK_STYLES =
  "text-muted-foreground hover:text-foreground cursor-pointer text-xs underline-offset-4 transition-colors hover:underline hover:decoration-dotted";

export function gridCols(count: number): PlanCols {
  if (count >= 4) return 4;
  if (count === 3) return 3;
  return 2;
}

type PlanDialogSize = "large" | "xlarge" | "xxlarge" | "xxxlarge";

export function dialogSize(planCount: number): PlanDialogSize {
  if (planCount <= 1) return "large";
  if (planCount === 2) return "xlarge";
  if (planCount === 3) return "xxlarge";
  return "xxxlarge";
}

function getRecPlan(
  productPath: "document" | "dataroom",
  override?: PlanKey,
): PlanKey {
  return override ?? recommendedPlanForPath(productPath);
}

export function isRecommendedPlan(planKey: PlanKey, ctx: RecCtx): boolean {
  if (!ctx.showRec) return false;
  return planKey === getRecPlan(ctx.productPath, ctx.recPlanKey);
}

export function pickerKey(
  plans: readonly { key: PlanKey }[],
  interval: BillingInterval,
  currency: BillingCurrency,
  scope?: string,
): string {
  const base = `${plans.map((plan) => plan.key).join("-")}-${interval}-${currency}`;
  return scope ? `${scope}-${base}` : base;
}

export function buildPlanSelection(
  planKey: PlanKey,
  interval: Interval,
  currency: Currency,
  sub: Pick<SubView, "currency">,
  intent: PlanIntent,
): PlanSelection {
  return {
    planKey,
    interval,
    currency: intent === "update" ? sub.currency : currency,
  };
}

export function actionDisabled(busy: boolean, loading: boolean) {
  return busy && !loading;
}

export function includedSeats(planKey: PlanKey): number {
  return getPlanCatalog(planKey).includedSeats;
}

export function onboardingSteps(
  _productPath: "document" | "dataroom",
  _planKey?: PlanKey | null,
): number {
  return 6;
}

export const ONBOARD_KEY = "onboarding_progress_v4";

export function clearOnboard() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ONBOARD_KEY);
  getQueryClient().removeQueries({
    queryKey: [`localStorage-${ONBOARD_KEY}`],
    exact: true,
  });
}

type OnboardingView =
  | "passkey"
  | "choice"
  | "plans"
  | "dataroom-create"
  | "dataroom-invite"
  | "document-invite"
  | "document-upload"
  | "private-s3";

export function onboardingView(
  step: number,
  choice: "document" | "dataroom" | null,
  _planKey?: PlanKey | null,
): OnboardingView | null {
  if (step === 1) return "passkey";
  if (step === 2) return "choice";
  if (step === 3) return choice ? "plans" : null;

  if (step === 4) {
    if (choice === "dataroom") return "dataroom-create";
    if (choice === "document") return "document-invite";
  }

  if (step === 5) {
    if (choice === "dataroom") return "dataroom-invite";
    if (choice === "document") return "document-upload";
  }

  if (step === 6 && choice) return "private-s3";

  return null;
}

export function clampOnboardingStep(
  step: number,
  totalSteps: number,
  planCompleted: boolean,
): number {
  let next = step;
  if (planCompleted && next < 4) next = 4;
  if (next > totalSteps) next = totalSteps;
  return next;
}

/** Seniority lives in `@hvelv/stripe/catalog`; re-exported here — do not redefine. */
export { planAtLeast, plansAtLeast };

/** Collapse into document/dataroom pairs only when both pairs exist, so either
 * focus mode shows the same card count. */
export function shouldPairPlanFamilies(
  plans: readonly { key: PlanKey }[],
): boolean {
  if (plans.length <= 3) return false;
  const keys = new Set(plans.map((plan) => plan.key));
  return (
    keys.has("personal") &&
    keys.has("pro") &&
    keys.has("businessPlus") &&
    keys.has("advanced")
  );
}

export function planPickerCount(plans: readonly { key: PlanKey }[]): number {
  return shouldPairPlanFamilies(plans) ? plans.length - 1 : plans.length;
}

export const RESOURCE_MIN_PLAN = "pro" as const satisfies PlanKey;

export function docCountScope(planKey: PlanMaybe): "org" | "dataroom" {
  return planAtLeast(planKey, "business") ? "dataroom" : "org";
}

function isLibraryUnmetered(planKey: PlanMaybe): boolean {
  return docCountScope(planKey) === "dataroom";
}

/** Dataroom writes need a plan that sells datarooms; a downgraded org keeps read access. */
export function dataroomWritesAllowed(planKey: PlanKey): boolean {
  return planLimits(planKey).datarooms !== 0;
}

/** Metering pool: personal/pro charge the org library pool; business+ charge each dataroom. */
export type DocumentScope =
  { kind: "org" } | { kind: "dataroom"; dataRoomId: string };

export function documentUploadScope(
  planKey: PlanKey,
  placements: { dataRoomId: string | null; libraryVisible: boolean },
): DocumentScope | null {
  if (isLibraryUnmetered(planKey)) {
    return placements.dataRoomId
      ? { kind: "dataroom", dataRoomId: placements.dataRoomId }
      : null;
  }
  return placements.libraryVisible ? { kind: "org" } : null;
}

function limitBeats(current: ResourceLimit, next: ResourceLimit): boolean {
  if (current == null) return false;
  if (next == null) return true;
  return next > current;
}

function recommendedPlanForCap(
  planKey: PlanMaybe,
  pick: (caps: ReturnType<typeof planLimits>) => ResourceLimit,
): PlanKey {
  if (planKey == null) return "pro";
  const current = pick(planLimits(planKey));
  for (const key of PLAN_ORDER) {
    if (PLAN_RANK[key] <= PLAN_RANK[planKey]) continue;
    if (limitBeats(current, pick(planLimits(key)))) return key;
  }
  return planKey;
}

export function recommendedPlanForDocCap(planKey: PlanMaybe): PlanKey {
  return recommendedPlanForCap(planKey, (caps) => caps.documents);
}

export function recommendedPlanForRoomCap(planKey: PlanMaybe): PlanKey {
  if (planKey == null) return "business";
  return recommendedPlanForCap(planKey, (caps) => caps.datarooms);
}

export function recommendedPlanForVersionCap(planKey: PlanMaybe): PlanKey {
  return recommendedPlanForCap(planKey, (caps) => caps.versionsPerFile);
}

export function minPlanForUploadBytes(bytes: number): PlanKey {
  const size = Number.isFinite(bytes) ? Math.max(0, bytes) : 0;
  for (const key of PLAN_ORDER) {
    if (planLimits(key).maxUploadBytes >= size) return key;
  }
  return "advanced";
}

export {
  clampLinkFeatures,
  linkDomainFeature,
  linkFeatClampActive,
  linkFeatClampPatch,
  type ClampOptions,
} from "./linkFeatClamp";

export {
  canUploadFolders,
  atCapacity,
  minPlanForFolderUploads,
  resourceLimit,
  maxUploadBytes,
  versionsPerFileLimit,
} from "@/features/billing/shared/plans/resourceLimits.ts";
export type {
  PlanResource,
  PlanHighlight,
  PlanMaybe,
} from "@/features/billing/shared/plans/resourceLimits.ts";
