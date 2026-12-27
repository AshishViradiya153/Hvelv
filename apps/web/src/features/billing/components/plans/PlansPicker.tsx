"use client";

import { useState, type ReactNode } from "react";

import {
  detectBillingCurrency,
  type BillingCurrency,
  type BillingInterval,
  type PlanDisplay,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import {
  PLAN_TEXT_LINK_STYLES,
  type PlanCols,
  type PlanHighlight,
} from "@/features/billing/shared/plans/planUi.ts";

import { BillingCurrencyToggle } from "./BillingCurrencyToggle";
import { BillingPeriodToggle } from "./BillingPeriodToggle";
import type { PlanCardMode, PlanLayout, TrialSelectKind } from "./PlanCard";
import { PlansGrid } from "./PlansGrid";
import { usePlanMsgs } from "./usePlanMsgs";

interface PlansPickerProps {
  plans: PlanDisplay[];
  productPath: "document" | "dataroom";
  title?: ReactNode | undefined;
  columns?: PlanCols | undefined;
  mode?: PlanCardMode | undefined;
  currentPlanKey?: PlanKey | undefined;
  currentInterval?: BillingInterval | undefined;
  loadingPlanKey: PlanKey | null;
  loadingKind?: TrialSelectKind | null | undefined;
  disabled?: boolean | undefined;
  onSelectPlan: (planKey: PlanKey, kind?: TrialSelectKind) => void;
  interval?: BillingInterval | undefined;
  onIntervalChange?: ((interval: BillingInterval) => void) | undefined;
  defaultInterval?: BillingInterval | undefined;
  currency?: BillingCurrency | undefined;
  onCurrencyChange?: ((currency: BillingCurrency) => void) | undefined;
  currencyEditable?: boolean | undefined;
  showRec?: boolean | undefined;
  density?: "default" | "compact" | undefined;
  savingsPlacement?: "inline" | "below" | undefined;
  layout?: PlanLayout | undefined;
  recPlanKey?: PlanKey | undefined;
  highlight?: PlanHighlight | undefined;
  billingEnabled?: boolean | undefined;
}

export function PlansPicker({
  plans,
  productPath,
  title,
  columns = 2,
  mode = "trial",
  currentPlanKey,
  currentInterval,
  loadingPlanKey,
  loadingKind = null,
  disabled = false,
  onSelectPlan,
  interval: intervalProp,
  onIntervalChange,
  defaultInterval = "year",
  currency: currencyProp,
  onCurrencyChange,
  currencyEditable = true,
  showRec = true,
  density = "default",
  savingsPlacement = "inline",
  layout = "default",
  recPlanKey,
  highlight,
  billingEnabled = true,
}: PlansPickerProps) {
  const [intervalState, setIntervalState] =
    useState<BillingInterval>(defaultInterval);
  const [currencyState, setCurrencyState] = useState<BillingCurrency>(
    () => currencyProp ?? detectBillingCurrency(),
  );

  const interval = intervalProp ?? intervalState;
  const currencyControlled = currencyProp !== undefined;
  const currency = currencyProp ?? currencyState;
  const canEditCurrency =
    currencyEditable && (!currencyControlled || onCurrencyChange != null);

  const onInterval = (next: BillingInterval) => {
    onIntervalChange?.(next);
    if (intervalProp === undefined) {
      setIntervalState(next);
    }
  };

  const onCurrency = (next: BillingCurrency) => {
    if (!currencyControlled) {
      setCurrencyState(next);
    }
    onCurrencyChange?.(next);
  };

  const spacing =
    density === "compact"
      ? savingsPlacement === "below"
        ? "space-y-3"
        : "space-y-4"
      : "space-y-6";

  return (
    <div className={spacing}>
      <div className="flex flex-col gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-4">
        {title ? (
          <div className="order-1 flex min-w-0 justify-center text-center md:order-2">
            {title}
          </div>
        ) : null}
        <div className="order-2 flex items-start justify-between gap-3 md:contents">
          <div className="md:order-1">
            <BillingPeriodToggle
              interval={interval}
              onChange={onInterval}
              savingsPlacement={savingsPlacement}
            />
          </div>
          <div className="flex justify-end md:order-3">
            <BillingCurrencyToggle
              currency={currency}
              onChange={canEditCurrency ? onCurrency : undefined}
              disabled={!canEditCurrency}
            />
          </div>
        </div>
      </div>
      <PlansGrid
        plans={plans}
        productPath={productPath}
        currency={currency}
        interval={interval}
        loadingPlanKey={loadingPlanKey}
        loadingKind={loadingKind}
        disabled={disabled}
        onSelectPlan={onSelectPlan}
        columns={columns}
        mode={mode}
        currentPlanKey={currentPlanKey}
        currentInterval={currentInterval}
        showRec={showRec}
        density={density}
        layout={layout}
        recPlanKey={recPlanKey}
        highlight={highlight}
        billingEnabled={billingEnabled}
      />
    </div>
  );
}

interface PlanListToggleProps {
  showAllPlans: boolean;
  onToggle: () => void;
  className?: string | undefined;
}

export function PlanListToggle({
  showAllPlans,
  onToggle,
  className,
}: PlanListToggleProps) {
  const messages = usePlanMsgs();

  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(PLAN_TEXT_LINK_STYLES, className)}
    >
      {showAllPlans ? messages.suggestedPlans : messages.compareAllPlans}
    </button>
  );
}
