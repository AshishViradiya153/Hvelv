import { useLingui } from "@lingui/react/macro";

import {
  FEATURE_TOOLTIPS,
  type ComparisonFeature,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Info } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import {
  COMPARISON_FEATURE_MSGS,
  COMPARISON_TOOLTIP_MSGS,
  comparisonMsg,
} from "@/features/billing/shared/plans/planComparisonMsgs";

import { ContactUsLink } from "../ContactUsLink";
import { usePlanMsgs } from "../usePlanMsgs";
import {
  FEATURE_COL,
  PLAN_COL_BODY,
  RECOMMENDED_COL,
} from "./planComparisonHelpers";
import { PlanFeatureValue } from "./renderFeatureValue";

export function FeatureRow({
  feature,
  visiblePlans,
  recommendedPlan,
  isHighlighted = false,
}: {
  feature: ComparisonFeature;
  visiblePlans: readonly PlanKey[];
  recommendedPlan: PlanKey;
  isHighlighted?: boolean | undefined;
}) {
  const messages = usePlanMsgs();
  const { i18n } = useLingui();
  return (
    <tr
      data-comparison-feature={feature.key}
      aria-current={isHighlighted ? "true" : undefined}
      className={cn(
        "group hover:bg-muted/50 transition-colors",
        isHighlighted && "bg-primary/5",
      )}
    >
      <th
        scope="row"
        className={cn(
          FEATURE_COL,
          "border-border border-r border-b px-3 py-3.5 text-left align-middle font-normal sm:px-5",
          isHighlighted && "border-primary/40 border-l-primary border-l-2",
        )}
      >
        <div className="flex flex-col items-start gap-1">
          {(() => {
            // Keyed by row so copy can change without losing the tooltip.
            const tooltipContent = FEATURE_TOOLTIPS[feature.key];

            if (tooltipContent) {
              return (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-primary group/tip inline-flex max-w-full min-w-0 cursor-help items-start gap-1.5 text-left text-sm leading-snug"
                    >
                      <span className="min-w-0 wrap-break-word underline-offset-2 group-hover/tip:underline">
                        {i18n._(
                          comparisonMsg(COMPARISON_FEATURE_MSGS, feature.name),
                        )}
                      </span>
                      <Info
                        className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 group-hover/tip:opacity-100"
                        aria-hidden
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="z-[100] max-w-xs">
                    <p className="text-xs">
                      {i18n._(
                        comparisonMsg(COMPARISON_TOOLTIP_MSGS, tooltipContent),
                      )}
                    </p>
                  </TooltipContent>
                </Tooltip>
              );
            }

            return (
              <span className="text-muted-foreground block min-w-0 text-sm leading-snug wrap-break-word">
                {i18n._(comparisonMsg(COMPARISON_FEATURE_MSGS, feature.name))}
              </span>
            );
          })()}
          {feature.contactUs ? (
            <ContactUsLink
              label={messages.contactUs}
              className="text-primary text-xs font-medium underline-offset-4 hover:underline"
            />
          ) : null}
        </div>
      </th>
      {visiblePlans.map((plan) => {
        const isRecommended = plan === recommendedPlan;
        return (
          <td
            key={plan}
            className={cn(
              PLAN_COL_BODY,
              "px-2 py-3.5 text-center align-middle sm:px-3",
              isRecommended
                ? cn(RECOMMENDED_COL, "border-b-border border-b")
                : "border-border border-b",
            )}
          >
            <PlanFeatureValue
              value={feature.values[plan]}
              featureKey={feature.key}
            />
          </td>
        );
      })}
    </tr>
  );
}
