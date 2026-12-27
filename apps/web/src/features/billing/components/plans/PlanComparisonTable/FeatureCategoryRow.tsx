import type { PlanKey } from "@hvelv/stripe/catalog";
import { ChevronDown } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import {
  FEATURE_COL,
  PLAN_COL_BODY,
  RECOMMENDED_COL,
} from "./planComparisonHelpers";

export function FeatureCategoryRow({
  title,
  isExpanded,
  onToggle,
  visiblePlans,
  recommendedPlan,
}: {
  title: string;
  isExpanded: boolean;
  onToggle: (categoryTitle: string) => void;
  visiblePlans: readonly PlanKey[];
  recommendedPlan: PlanKey;
}) {
  return (
    <tr>
      <td
        className={cn(
          FEATURE_COL,
          "border-border z-20 border-r border-b-2 px-0",
        )}
      >
        <button
          type="button"
          onClick={() => onToggle(title)}
          aria-expanded={isExpanded}
          className="text-foreground hover:text-primary flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-4 text-left text-sm font-semibold tracking-tight sm:px-5"
        >
          <ChevronDown
            className={cn(
              "text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform duration-200",
              !isExpanded && "-rotate-90",
            )}
            aria-hidden
          />
          <span className="min-w-0 wrap-break-word">{title}</span>
        </button>
      </td>
      {visiblePlans.map((plan) => {
        const isRecommended = plan === recommendedPlan;
        return (
          <td
            key={plan}
            className={cn(
              PLAN_COL_BODY,
              isRecommended
                ? cn(RECOMMENDED_COL, "border-b-border border-b-2")
                : "border-border border-b-2",
            )}
          />
        );
      })}
    </tr>
  );
}
