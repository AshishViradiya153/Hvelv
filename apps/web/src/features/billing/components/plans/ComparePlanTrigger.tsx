"use client";

import { useState } from "react";

import type {
  BillingCurrency,
  BillingInterval,
  ComparisonFeatureKey,
  PlanKey,
} from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import { ComparePlanSheet } from "@/features/billing/components/plans/ComparePlanSheet";
import { usePlanMsgs } from "@/features/billing/components/plans/usePlanMsgs";
import { PLAN_TEXT_LINK_STYLES } from "@/features/billing/shared/plans/planUi.ts";

interface ComparePlanTriggerProps {
  className?: string | undefined;
  currentPlanKey?: PlanKey | undefined;
  recPlanKey?: PlanKey | undefined;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan?: ((planKey: PlanKey) => void) | undefined;
  /** Rows to point at: the feature the viewer tried to unlock. */
  highlightKeys?: readonly ComparisonFeatureKey[] | undefined;
  /** When opened from a feature gate, only these plans satisfy the gate. */
  allowedPlanKeys?: readonly PlanKey[] | undefined;
  intent?: "subscribe" | "update" | undefined;
  interval?: BillingInterval | undefined;
  onIntervalChange?: ((interval: BillingInterval) => void) | undefined;
  currency?: BillingCurrency | undefined;
  onCurrencyChange?: ((currency: BillingCurrency) => void) | undefined;
  currencyEditable?: boolean | undefined;
}

export function ComparePlanTrigger({
  className,
  currentPlanKey,
  recPlanKey,
  loadingPlanKey,
  onSelectPlan,
  highlightKeys,
  allowedPlanKeys,
  intent,
  interval,
  onIntervalChange,
  currency,
  onCurrencyChange,
  currencyEditable,
}: ComparePlanTriggerProps) {
  const messages = usePlanMsgs();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(PLAN_TEXT_LINK_STYLES, className)}
      >
        {messages.comparePlan}
      </button>
      <ComparePlanSheet
        open={open}
        onOpenChange={setOpen}
        currentPlanKey={currentPlanKey}
        recPlanKey={recPlanKey}
        loadingPlanKey={loadingPlanKey}
        highlightKeys={highlightKeys}
        allowedPlanKeys={allowedPlanKeys}
        intent={intent}
        interval={interval}
        onIntervalChange={onIntervalChange}
        currency={currency}
        onCurrencyChange={onCurrencyChange}
        currencyEditable={currencyEditable}
        onSelectPlan={
          onSelectPlan
            ? (planKey) => {
                onSelectPlan(planKey);
                setOpen(false);
              }
            : undefined
        }
      />
    </>
  );
}
