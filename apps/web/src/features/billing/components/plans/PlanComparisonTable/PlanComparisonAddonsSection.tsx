"use client";

import { useLingui } from "@lingui/react/macro";

import {
  extraUserPriceLabel,
  privateS3PriceLabel,
  type BillingCurrency,
  type BillingInterval,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Check, Info } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { usePlanMsgs } from "../usePlanMsgs";
import {
  FEATURE_COL,
  PLAN_COL_BODY,
  RECOMMENDED_COL,
} from "./planComparisonHelpers";

export function PlanComparisonAddonsSection({
  rows,
  visiblePlans,
  recommendedPlan,
  interval,
  currency,
}: {
  rows: readonly ("extraUsers" | "privateS3")[];
  visiblePlans: readonly PlanKey[];
  recommendedPlan: PlanKey;
  interval: BillingInterval;
  currency: BillingCurrency;
}) {
  const messages = usePlanMsgs();
  const { i18n } = useLingui();
  if (rows.length === 0) return null;

  const addonRows = rows.map((key) =>
    key === "extraUsers"
      ? {
          key,
          label: messages.extraUsersLabel,
          tooltip: messages.extraUsersTooltip,
          price: (plan: PlanKey) =>
            messages.extraUserRate(
              extraUserPriceLabel(plan, currency, interval),
            ),
        }
      : {
          key,
          label: messages.privateS3Label,
          tooltip: messages.privateS3Tooltip,
          price: () =>
            `${privateS3PriceLabel(currency, interval)}${interval === "year" ? messages.perYear : messages.perMonth}`,
        },
  );

  return (
    <>
      <tr>
        <td
          className={cn(
            FEATURE_COL,
            "border-border z-20 border-r border-b-2 px-5 py-4",
          )}
        >
          <span className="text-foreground text-sm font-semibold tracking-tight">
            {messages.addonsTitle}
          </span>
        </td>
        {visiblePlans.map((plan) => (
          <td
            key={plan}
            className={cn(
              PLAN_COL_BODY,
              "border-border border-b-2",
              plan === recommendedPlan && RECOMMENDED_COL,
            )}
          />
        ))}
      </tr>
      {addonRows.map((row) => (
        <tr key={row.key} className="group hover:bg-muted/50 transition-colors">
          <th
            scope="row"
            className={cn(
              FEATURE_COL,
              "border-border border-r border-b px-3 py-3.5 text-left align-middle font-normal sm:px-5",
            )}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-primary group/tip inline-flex max-w-full min-w-0 cursor-help items-start gap-1.5 text-left text-sm leading-snug"
                >
                  <span className="min-w-0 wrap-break-word underline-offset-2 group-hover/tip:underline">
                    {row.label}
                  </span>
                  <Info
                    className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 group-hover/tip:opacity-100"
                    aria-hidden
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="z-[100] max-w-xs">
                <p className="text-xs">{i18n._(row.tooltip)}</p>
              </TooltipContent>
            </Tooltip>
          </th>
          {visiblePlans.map((plan) => (
            <td
              key={plan}
              className={cn(
                PLAN_COL_BODY,
                "border-border border-b px-2 py-3.5 text-center align-middle text-xs sm:px-3",
                plan === recommendedPlan && RECOMMENDED_COL,
              )}
            >
              <span className="text-foreground inline-flex items-center justify-center gap-1 font-medium whitespace-nowrap">
                <Check
                  className="text-primary h-3.5 w-3.5 shrink-0"
                  aria-hidden
                />
                {row.price(plan)}
              </span>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
