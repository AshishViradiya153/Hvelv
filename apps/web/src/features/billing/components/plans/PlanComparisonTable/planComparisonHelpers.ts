import {
  PLAN_ORDER,
  RECOMMENDED_COMPARISON_PLAN,
  type PlanKey,
} from "@hvelv/stripe/catalog";

export function recommendedComparisonPlan(
  recPlanKey: PlanKey | undefined,
): PlanKey {
  if (recPlanKey == null || !PLAN_ORDER.includes(recPlanKey)) {
    return RECOMMENDED_COMPARISON_PLAN;
  }
  return recPlanKey;
}

export const FEATURE_COL_PX = 240;
export const PLAN_COL_PX = 160;

export function tablePixelWidth(planCount: number) {
  return FEATURE_COL_PX + PLAN_COL_PX * planCount;
}

export const TABLE_CLASS = "table-fixed border-separate border-spacing-0";
export const FEATURE_COL =
  "sticky left-0 z-10 overflow-hidden bg-background group-hover:bg-muted/50";
export const PLAN_COL_BODY = "overflow-hidden";
export const PLAN_COL_HEADER = "overflow-visible";
export const STICKY_BAR = "sticky top-0 z-30";
export const RECOMMENDED_COL = "bg-sidebar-accent border-x border-primary";
export const RECOMMENDED_HEADER =
  "relative rounded-t-xl border-t border-primary shadow-md ring-2 ring-primary/10";
export const RECOMMENDED_FOOTER = "rounded-b-xl border-b border-primary";
