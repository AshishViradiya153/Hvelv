"use client";

import type {
  BillingCurrency,
  BillingInterval,
  ComparisonFeatureKey,
  PlanKey,
} from "@hvelv/stripe/catalog";
import { X } from "@hvelv/ui/components/icons";
import { ScrollArea } from "@hvelv/ui/components/scrollArea";
import {
  ResizableSheetContent,
  Sheet,
  SheetClose,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

import { PlanComparisonTable } from "@/features/billing/components/plans/PlanComparisonTable";
import { usePlanMsgs } from "@/features/billing/components/plans/usePlanMsgs";

import { BillingCurrencyToggle } from "./BillingCurrencyToggle";
import { BillingPeriodToggle } from "./BillingPeriodToggle";

interface ComparePlanSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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

export function ComparePlanSheet({
  open,
  onOpenChange,
  currentPlanKey,
  recPlanKey,
  loadingPlanKey,
  onSelectPlan,
  highlightKeys,
  allowedPlanKeys,
  intent,
  interval = "month",
  onIntervalChange,
  currency = "usd",
  onCurrencyChange,
  currencyEditable = false,
}: ComparePlanSheetProps) {
  const messages = usePlanMsgs();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        side="right"
        storageKey="compare-plan-sheet-width"
        defaultWidth={1120}
        minWidth={720}
        className="z-[70] w-full gap-0 sm:max-w-none"
        resizeLabel={messages.resizeComparisonPanel}
        showCloseButton={false}
      >
        <SheetHeader className="border-border shrink-0 border-b px-6 py-4">
          <SheetClose
            aria-label={messages.closeComparison}
            className="absolute top-4 right-4"
          >
            <X className="size-4" aria-hidden />
          </SheetClose>
          <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
            <div className="min-w-0">
              <SheetTitle className="text-xl">
                {messages.comparePlanTitle}
              </SheetTitle>
              <SheetDescription className="text-muted-foreground text-xs">
                {messages.comparePlanDescription}
              </SheetDescription>
            </div>
            <div className="flex items-center gap-3">
              <BillingPeriodToggle
                interval={interval}
                onChange={(value) => onIntervalChange?.(value)}
                savingsPlacement="none"
                disabled={onIntervalChange == null}
              />
              <BillingCurrencyToggle
                currency={currency}
                onChange={onCurrencyChange}
                disabled={!currencyEditable || onCurrencyChange == null}
              />
            </div>
          </div>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1 px-6 pb-2 [&_[data-radix-scroll-area-viewport]>div]:!block [&_[data-radix-scroll-area-viewport]>div]:!min-w-0">
          <PlanComparisonTable
            currentPlanKey={currentPlanKey}
            recPlanKey={recPlanKey}
            loadingPlanKey={loadingPlanKey}
            onSelectPlan={onSelectPlan}
            highlightKeys={highlightKeys}
            allowedPlanKeys={allowedPlanKeys}
            intent={intent}
            interval={interval}
            currency={currency}
          />
        </ScrollArea>
      </ResizableSheetContent>
    </Sheet>
  );
}
