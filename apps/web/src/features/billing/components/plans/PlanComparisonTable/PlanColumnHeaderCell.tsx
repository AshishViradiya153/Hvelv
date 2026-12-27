import {
  getPlanByKey,
  type BillingCurrency,
  type BillingInterval,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Star } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { PlanPriceDisplay } from "../PlanPriceDisplay";
import { usePlanMsgs } from "../usePlanMsgs";
import { PlanColumnCta } from "./PlanColumnCta";
import {
  PLAN_COL_HEADER,
  RECOMMENDED_COL,
  RECOMMENDED_HEADER,
} from "./planComparisonHelpers";

function RecommendedBadge({ label }: { label: string }) {
  return (
    <span className="bg-primary text-primary-foreground inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap">
      <Star className="h-3 w-3 shrink-0 fill-current" />
      {label}
    </span>
  );
}

export function PlanColumnHeaderCell({
  planKey,
  planLabel,
  isRecommended,
  currentPlanKey,
  loadingPlanKey,
  onSelectPlan,
  allowedPlanKeys,
  intent,
  interval,
  currency,
  messages,
}: {
  planKey: PlanKey;
  planLabel: string;
  isRecommended: boolean;
  currentPlanKey?: PlanKey | undefined;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan?: ((planKey: PlanKey) => void) | undefined;
  allowedPlanKeys?: readonly PlanKey[] | undefined;
  intent?: "subscribe" | "update" | undefined;
  interval: BillingInterval;
  currency: BillingCurrency;
  messages: ReturnType<typeof usePlanMsgs>;
}) {
  return (
    <th
      scope="col"
      className={cn(
        PLAN_COL_HEADER,
        "bg-background px-2 py-5 text-center align-bottom sm:px-3",
        isRecommended
          ? cn(RECOMMENDED_COL, RECOMMENDED_HEADER, "border-b-border border-b")
          : "border-border border-b",
      )}
    >
      {isRecommended ? (
        <div className="pointer-events-none absolute inset-x-0 -top-3 z-20 flex justify-center">
          <RecommendedBadge label={messages.recommended} />
        </div>
      ) : null}
      <div className="mx-auto flex w-full max-w-full flex-col items-center gap-1.5">
        <span
          className={cn(
            "text-foreground block w-full truncate text-sm font-semibold tracking-tight sm:text-base",
            isRecommended && "text-primary",
          )}
        >
          {planLabel}
        </span>
        <PlanPriceDisplay
          plan={getPlanByKey(planKey)}
          currency={currency}
          interval={interval}
          perMonthLabel={messages.perMonth}
          perYearLabel={messages.perYear}
          variant="compact"
        />
        <PlanColumnCta
          planKey={planKey}
          planLabel={planLabel}
          currentPlanKey={currentPlanKey}
          loadingPlanKey={loadingPlanKey}
          onSelectPlan={onSelectPlan}
          allowedPlanKeys={allowedPlanKeys}
          intent={intent}
          messages={messages}
        />
      </div>
    </th>
  );
}
