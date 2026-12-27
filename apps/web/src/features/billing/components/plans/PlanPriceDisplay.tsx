"use client";

import { useLingui } from "@lingui/react/macro";

import {
  formatPlanPrice,
  getAnnualTotalPrice,
  getDisplayedPrice,
  getMonthlyListPrice,
  type BillingCurrency,
  type BillingInterval,
  type PlanDisplay,
} from "@hvelv/stripe/catalog";
import { AnimatedNumber } from "@hvelv/ui/components/animatedNumber";
import { cn } from "@hvelv/ui/lib/utils";

interface PlanPriceDisplayProps {
  plan: PlanDisplay;
  currency: BillingCurrency;
  interval: BillingInterval;
  perMonthLabel: string;
  perYearLabel: string;
  variant?: "card" | "inline" | "compact" | undefined;
  yearTotalSide?: "below" | "right" | undefined;
  className?: string | undefined;
}

export function PlanPriceDisplay({
  plan,
  currency,
  interval,
  perMonthLabel,
  perYearLabel,
  variant = "card",
  yearTotalSide = "below",
  className,
}: PlanPriceDisplayProps) {
  const { i18n } = useLingui();
  const locale = i18n.locale;
  const perMonth = getDisplayedPrice(plan, currency, interval);
  const isAnnual = interval === "year";
  const listMonthly = getMonthlyListPrice(plan, currency);
  const showStrikethrough = isAnnual && listMonthly > perMonth;
  const annualTotal = isAnnual ? getAnnualTotalPrice(plan, currency) : null;

  if (variant === "compact") {
    return (
      <div className="flex flex-col items-center gap-0.5 text-xs">
        <div className="flex items-baseline gap-1">
          {showStrikethrough ? (
            <span className="text-muted-foreground line-through">
              {formatPlanPrice(listMonthly, currency, locale)}
            </span>
          ) : null}
          <span className="text-foreground font-semibold">
            {formatPlanPrice(perMonth, currency, locale)}
          </span>
          <span className="text-muted-foreground">{perMonthLabel}</span>
        </div>
        {annualTotal != null ? (
          <span className="text-muted-foreground text-xs">
            {formatPlanPrice(annualTotal, currency, locale)}
            {perYearLabel}
          </span>
        ) : null}
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <span
        className={cn(
          "text-muted-foreground flex flex-wrap items-baseline gap-x-1 gap-y-0.5 text-xs",
          className,
        )}
      >
        {showStrikethrough ? (
          <span className="text-muted-foreground line-through">
            {formatPlanPrice(listMonthly, currency, locale)}
          </span>
        ) : null}
        <span className="text-foreground font-medium">
          {formatPlanPrice(perMonth, currency, locale)}
        </span>
        <span>{perMonthLabel}</span>
        {annualTotal != null ? (
          <>
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <span className="text-foreground font-medium">
              {formatPlanPrice(annualTotal, currency, locale)}
            </span>
            <span>{perYearLabel}</span>
          </>
        ) : null}
      </span>
    );
  }

  const monthlyPrice = (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      {showStrikethrough ? (
        <span className="text-muted-foreground text-lg line-through">
          {formatPlanPrice(listMonthly, currency, locale)}
        </span>
      ) : null}
      <div className="flex items-baseline gap-1">
        <span className="text-foreground text-2xl font-bold">
          <AnimatedNumber
            value={perMonth}
            formatValue={(value) =>
              formatPlanPrice(Math.round(value), currency, locale)
            }
          />
        </span>
        <span className="text-muted-foreground text-xs">{perMonthLabel}</span>
      </div>
    </div>
  );

  const annualTotalPrice =
    annualTotal != null ? (
      <p className="text-muted-foreground shrink-0 text-xs">
        <span className="text-foreground font-medium">
          {formatPlanPrice(annualTotal, currency, locale)}
        </span>
        {perYearLabel}
      </p>
    ) : null;

  if (yearTotalSide === "right") {
    return (
      <div
        className={cn("flex w-full items-end justify-between gap-2", className)}
      >
        {monthlyPrice}
        {annualTotalPrice}
      </div>
    );
  }

  return (
    <div className={cn("space-y-0.5", className)}>
      {monthlyPrice}
      {annualTotalPrice}
    </div>
  );
}
