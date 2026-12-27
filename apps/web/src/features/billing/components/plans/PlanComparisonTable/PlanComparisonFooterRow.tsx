import type { PlanKey } from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import { usePlanMsgs } from "../usePlanMsgs";
import { PlanColumnCta } from "./PlanColumnCta";
import {
  FEATURE_COL,
  PLAN_COL_BODY,
  RECOMMENDED_COL,
  RECOMMENDED_FOOTER,
} from "./planComparisonHelpers";

export function PlanComparisonFooterRow({
  visiblePlans,
  recommendedPlan,
  currentPlanKey,
  loadingPlanKey,
  onSelectPlan,
  messages,
}: {
  visiblePlans: readonly PlanKey[];
  recommendedPlan: PlanKey;
  currentPlanKey?: PlanKey | undefined;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan?: ((planKey: PlanKey) => void) | undefined;
  messages: ReturnType<typeof usePlanMsgs>;
}) {
  return (
    <tr>
      <td
        className={cn(
          FEATURE_COL,
          "border-border z-20 border-r px-3 py-4 sm:px-5",
        )}
      />
      {visiblePlans.map((planKey) => {
        const isRecommended = planKey === recommendedPlan;
        return (
          <td
            key={planKey}
            className={cn(
              PLAN_COL_BODY,
              "px-2 py-4 text-center align-middle sm:px-3",
              isRecommended && RECOMMENDED_COL,
              isRecommended && RECOMMENDED_FOOTER,
              !isRecommended && "border-border border-b",
            )}
          >
            <PlanColumnCta
              planKey={planKey}
              planLabel={messages.planNames[planKey]}
              currentPlanKey={currentPlanKey}
              loadingPlanKey={loadingPlanKey}
              onSelectPlan={onSelectPlan}
              messages={messages}
            />
          </td>
        );
      })}
    </tr>
  );
}
