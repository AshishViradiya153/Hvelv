/* @license Enterprise */

"use client";

import { useEffect, useMemo, useReducer, useRef } from "react";

import {
  getPlanByKey,
  pathForPlan,
  recommendedPlanForTrial,
  recommendedPlanForUpdate,
  subscribePlans,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import {
  ComparePlanTrigger,
  PlanListToggle,
  PlansPicker,
  usePlanMsgs,
} from "@/features/billing/components/plans";
import { PlanUpdateConfirm } from "@/features/billing/components/PlanUpdateConfirm";
import { comparisonRowsFor } from "@/features/billing/shared/plans/planFeatureRows.ts";
import {
  buildPlanSelection,
  COMPACT_PICKER,
  dialogSize,
  gridCols,
  pickerKey,
  planPickerCount,
  type PlanHighlight,
} from "@/features/billing/shared/plans/planUi.ts";
import {
  isNoPlan,
  isTrialingNow,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type {
  PlanIntent,
  PlanSelection,
  SubView,
} from "@/features/billing/shared/types";

interface PlanChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: SubView;
  intent: PlanIntent;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan: (selection: PlanSelection) => void | Promise<boolean>;
  planKeys?: PlanKey[] | undefined;
  recPlanKey?: PlanKey | undefined;
  highlight?: PlanHighlight | undefined;
  initialPlanKey?: PlanKey | null | undefined;
}

type DialogState = {
  showAll: boolean;
  interval: SubView["interval"];
  currency: SubView["currency"];
  pending: PlanSelection | null;
};

type DialogAction =
  | {
      type: "reset";
      interval: SubView["interval"];
      currency: SubView["currency"];
    }
  | { type: "toggleAll" }
  | { type: "interval"; value: SubView["interval"] }
  | { type: "currency"; value: SubView["currency"] }
  | { type: "pending"; value: PlanSelection | null };

function dialogReducer(state: DialogState, action: DialogAction): DialogState {
  switch (action.type) {
    case "reset":
      return {
        showAll: false,
        interval: action.interval,
        currency: action.currency,
        pending: null,
      };
    case "toggleAll":
      return { ...state, showAll: !state.showAll, pending: null };
    case "interval":
      return { ...state, interval: action.value, pending: null };
    case "currency":
      return { ...state, currency: action.value, pending: null };
    case "pending":
      return { ...state, pending: action.value };
  }
}

export function PlanChangeDialog({
  open,
  onOpenChange,
  subscription,
  intent,
  loadingPlanKey = null,
  onSelectPlan,
  planKeys,
  recPlanKey: recPlanOverride,
  highlight,
  initialPlanKey = null,
}: PlanChangeDialogProps) {
  const msgs = usePlanMsgs();
  const [state, dispatch] = useReducer(dialogReducer, {
    showAll: false,
    interval: subscription.interval,
    currency: subscription.currency,
    pending: null,
  });
  const planKey = subscription.planKey ?? "pro";
  const productPath = pathForPlan(planKey);
  const setupOnly = isNoPlan(subscription);
  const recPlanKey =
    recPlanOverride ??
    (intent === "update"
      ? recommendedPlanForUpdate(planKey)
      : setupOnly
        ? "pro"
        : recommendedPlanForTrial(planKey));
  const consumedInitialPlan = useRef<PlanKey | null>(null);
  // The comparison sheet points at the row for the locked feature.
  const comparisonHighlightKeys = useMemo(
    () => comparisonRowsFor(highlight),
    [highlight],
  );

  const onDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && loadingPlanKey) return;
    if (nextOpen) {
      dispatch({
        type: "reset",
        interval: subscription.interval,
        currency: subscription.currency,
      });
    } else {
      dispatch({ type: "pending", value: null });
      consumedInitialPlan.current = null;
    }
    onOpenChange(nextOpen);
  };

  const onPlanPick = (planKey: PlanKey) => {
    const selection = buildPlanSelection(
      planKey,
      state.interval,
      state.currency,
      subscription,
      intent,
    );
    if (intent === "update") {
      dispatch({ type: "pending", value: selection });
      return;
    }
    void onSelectPlan(selection);
  };

  useEffect(() => {
    if (!open || initialPlanKey == null || intent !== "update") return;
    if (consumedInitialPlan.current === initialPlanKey) return;
    consumedInitialPlan.current = initialPlanKey;

    dispatch({
      type: "reset",
      interval: subscription.interval,
      currency: subscription.currency,
    });
    dispatch({
      type: "pending",
      value: buildPlanSelection(
        initialPlanKey,
        subscription.interval,
        subscription.currency,
        subscription,
        intent,
      ),
    });
  }, [open, initialPlanKey, intent, subscription]);

  const onConfirm = () => {
    if (!state.pending || loadingPlanKey) return;
    void Promise.resolve(
      onSelectPlan(
        buildPlanSelection(
          state.pending.planKey,
          state.interval,
          state.currency,
          subscription,
          intent,
        ),
      ),
    ).then((success) => {
      if (success) dispatch({ type: "pending", value: null });
    });
  };

  const onConfirmClose = (nextOpen: boolean) => {
    if (!nextOpen && loadingPlanKey) return;
    if (!nextOpen) dispatch({ type: "pending", value: null });
  };

  const plans =
    planKeys != null && !state.showAll
      ? planKeys.map((key) => getPlanByKey(key))
      : subscribePlans(planKey, state.showAll);
  const visibleCount = planPickerCount(plans);
  const listKey = pickerKey(plans, state.interval, state.currency, intent);
  const title = intent === "update" ? msgs.updatePlanTitle : msgs.title;
  const description =
    intent === "update"
      ? msgs.updatePlanDialogDescription
      : msgs.planDialogDescription;
  const confirmLoading =
    state.pending != null && loadingPlanKey === state.pending.planKey;

  return (
    <Dialog open={open} onOpenChange={onDialogOpenChange}>
      <DialogContent
        size={dialogSize(visibleCount)}
        className="max-h-[min(95vh,920px)] overflow-hidden p-0"
      >
        <div className="max-h-[min(95vh,920px)] overflow-y-auto px-4 pt-6 pb-4 sm:px-6">
          <DialogDescription className="sr-only">
            {description}
          </DialogDescription>
          <PlansPicker
            key={listKey}
            plans={plans}
            productPath={productPath}
            title={
              <DialogTitle className="text-foreground text-center text-lg font-semibold sm:text-xl md:text-2xl">
                {title}
              </DialogTitle>
            }
            columns={gridCols(visibleCount)}
            mode={intent === "update" ? "update" : "subscribe"}
            currentPlanKey={
              setupOnly ? undefined : (subscription.planKey ?? undefined)
            }
            currentInterval={
              intent === "update" ? subscription.interval : undefined
            }
            interval={state.interval}
            onIntervalChange={(value) => dispatch({ type: "interval", value })}
            currency={state.currency}
            onCurrencyChange={
              intent === "subscribe"
                ? (value) => dispatch({ type: "currency", value })
                : undefined
            }
            currencyEditable={intent === "subscribe"}
            loadingPlanKey={loadingPlanKey}
            onSelectPlan={onPlanPick}
            showRec
            recPlanKey={recPlanKey}
            highlight={highlight}
            {...COMPACT_PICKER}
          />
          <div className="mt-4 flex items-center justify-center gap-2">
            <PlanListToggle
              showAllPlans={state.showAll}
              onToggle={() => dispatch({ type: "toggleAll" })}
            />
            <span className="text-muted-foreground text-xs" aria-hidden="true">
              ·
            </span>
            <ComparePlanTrigger
              currentPlanKey={
                setupOnly ? undefined : (subscription.planKey ?? undefined)
              }
              recPlanKey={recPlanKey}
              loadingPlanKey={loadingPlanKey}
              // Focus the sheet on the feature that blocked the viewer.
              highlightKeys={comparisonHighlightKeys}
              allowedPlanKeys={planKeys}
              intent={intent}
              interval={state.interval}
              onIntervalChange={(value) =>
                dispatch({ type: "interval", value })
              }
              currency={state.currency}
              onCurrencyChange={
                intent === "subscribe"
                  ? (value) => dispatch({ type: "currency", value })
                  : undefined
              }
              currencyEditable={intent === "subscribe"}
              onSelectPlan={onPlanPick}
            />
          </div>
        </div>
      </DialogContent>
      {intent === "update" ? (
        <PlanUpdateConfirm
          open={state.pending != null}
          selection={state.pending}
          loading={confirmLoading}
          onOpenChange={onConfirmClose}
          onConfirm={onConfirm}
          isTrialing={isTrialingNow(subscription)}
          currentPlanKey={
            setupOnly ? undefined : (subscription.planKey ?? undefined)
          }
        />
      ) : null}
    </Dialog>
  );
}
