import { PLAN_RANK, type PlanKey } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";

import { usePlanMsgs } from "../usePlanMsgs";

export function PlanColumnCta({
  planKey,
  planLabel,
  currentPlanKey,
  loadingPlanKey,
  onSelectPlan,
  allowedPlanKeys,
  intent = "subscribe",
  messages,
}: {
  planKey: PlanKey;
  planLabel: string;
  currentPlanKey?: PlanKey | undefined;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan?: ((planKey: PlanKey) => void) | undefined;
  allowedPlanKeys?: readonly PlanKey[] | undefined;
  intent?: "subscribe" | "update" | undefined;
  messages: ReturnType<typeof usePlanMsgs>;
}) {
  const isCurrent = planKey === currentPlanKey;
  const isLoading = loadingPlanKey === planKey;
  const isEligible =
    allowedPlanKeys == null || allowedPlanKeys.includes(planKey);
  const isActionable = !isCurrent && isEligible && onSelectPlan != null;
  const minAllowedKey = allowedPlanKeys?.length
    ? allowedPlanKeys.reduce((min, key) =>
        PLAN_RANK[key] < PLAN_RANK[min] ? key : min,
      )
    : undefined;
  const requirement = minAllowedKey
    ? messages.requiresPlan(messages.planNames[minAllowedKey])
    : undefined;
  const label = isLoading
    ? messages.processing
    : isCurrent
      ? messages.currentPlan
      : !isEligible
        ? messages.notEligible
        : intent === "update"
          ? messages.updatePlan
          : messages.choosePlan;

  return (
    <Button
      type="button"
      size="sm"
      variant={
        isCurrent || !isEligible
          ? "outline"
          : isActionable && !isLoading
            ? "shine"
            : "default"
      }
      loading={isLoading}
      disabled={!isActionable || isLoading}
      title={!isCurrent && !isEligible ? requirement : undefined}
      className="h-7 w-full max-w-full text-xs"
      text={label}
      aria-label={
        !isCurrent && !isEligible
          ? `${messages.notEligible} - ${planLabel}. ${requirement ?? ""}`
          : isLoading
            ? `${messages.processing} - ${planLabel}`
            : `${label} - ${planLabel}`
      }
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (isActionable && !isLoading) onSelectPlan(planKey);
      }}
    />
  );
}
