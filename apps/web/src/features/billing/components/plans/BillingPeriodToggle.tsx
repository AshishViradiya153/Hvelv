"use client";

import { Trans } from "@lingui/react/macro";

import {
  getPlanByKey,
  PLAN_ORDER,
  type BillingInterval,
} from "@hvelv/stripe/catalog";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";

import { usePlanMsgs } from "./usePlanMsgs";

const MAX_ANNUAL_DISCOUNT = Math.round(
  Math.max(
    ...PLAN_ORDER.flatMap((plan) =>
      Object.values(getPlanByKey(plan).prices).map(
        ({ monthly, annualPerMonth }) => (1 - annualPerMonth / monthly) * 100,
      ),
    ),
  ),
);

export function BillingPeriodToggle({
  interval,
  onChange,
  savingsPlacement = "inline",
  disabled = false,
}: {
  interval: BillingInterval;
  onChange: (interval: BillingInterval) => void;
  savingsPlacement?: "inline" | "below" | "none" | undefined;
  disabled?: boolean | undefined;
}) {
  const messages = usePlanMsgs();
  const showInlineSavings = savingsPlacement === "inline";
  const showBelowSavings = savingsPlacement === "below";

  return (
    <div className="flex flex-col items-start gap-1.5">
      <SegmentedControl
        type="single"
        value={interval}
        disabled={disabled}
        onValueChange={(value) => {
          if (disabled) return;
          if (value === "month" || value === "year") onChange(value);
        }}
      >
        <SegmentedControlItem value="month" className="min-w-18">
          {messages.monthly}
        </SegmentedControlItem>
        <SegmentedControlItem value="year" className="min-w-18">
          {messages.yearly}
          {showInlineSavings ? (
            <span className="text-primary text-xs font-semibold">
              <Trans>Save up to {MAX_ANNUAL_DISCOUNT}%</Trans>
            </span>
          ) : null}
        </SegmentedControlItem>
      </SegmentedControl>

      {showBelowSavings ? (
        <p className="text-left text-xs leading-none">
          <span className="text-success dark:text-success font-medium">
            <Trans>Save up to {MAX_ANNUAL_DISCOUNT}%</Trans>
          </span>
        </p>
      ) : null}
    </div>
  );
}
