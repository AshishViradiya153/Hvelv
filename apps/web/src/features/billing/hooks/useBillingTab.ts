/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { selectPlan } from "@/features/billing/shared/plans/selectPlan.ts";
import {
  canAddSeat,
  canConvertToYearly,
  canOpenPlan,
  clampReductionTarget,
  formatDateLong,
  isActive,
  isPayDue,
  isTrialing,
  minExtraSeats,
  planIntent,
  seatsDelta,
  trialHasCard,
  trialNeedsCard,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type {
  PlanIntent,
  PlanSelection,
  SubView,
} from "@/features/billing/shared/types";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import { useStripeActions, type StripeMsgs } from "./useStripeActions";

interface BillingTabOptions {
  subscription: SubView | null;
  canManage: boolean;
  billingEnabled: boolean;
  hasPaymentMethod: boolean | null;
  messages: StripeMsgs & { continueTrialSuccess: string };
  onSubChanged?: (() => void) | undefined;
}

type BillingDialog = "none" | "plan" | "seats";

export function useBillingTab({
  subscription,
  canManage,
  billingEnabled,
  hasPaymentMethod,
  messages,
  onSubChanged,
}: BillingTabOptions) {
  const { i18n } = useLingui();
  const locale = normalizeLocale(i18n.locale);
  const [activeDialog, setActiveDialog] = useState<BillingDialog>("none");

  const actions = useStripeActions(billingEnabled, {
    ...messages,
    continuePlanSuccess:
      subscription != null && isTrialing(subscription)
        ? messages.continueTrialSuccess
        : messages.continuePlanSuccess,
  });

  const dialogSub =
    billingEnabled && canManage && canOpenPlan(subscription)
      ? subscription
      : null;
  const dialogIntent: PlanIntent = planIntent(subscription);

  const sections = useMemo(() => {
    const hasCustomer = Boolean(subscription?.stripeCustomerId);
    const withCardTrial = trialHasCard(subscription, hasPaymentMethod);
    const noCardTrial = trialNeedsCard(subscription, hasPaymentMethod);
    const paidActive = subscription != null && isActive(subscription);
    const canCancelOrContinue =
      Boolean(subscription?.stripeSubId) &&
      canManage &&
      (paidActive || withCardTrial);
    const showContinueSection = Boolean(
      canCancelOrContinue &&
      subscription?.cancelAtEnd &&
      !isTrialing(subscription),
    );

    return {
      payment:
        billingEnabled &&
        hasCustomer &&
        canManage &&
        !isPayDue(subscription) &&
        !noCardTrial,
      cancel: Boolean(
        billingEnabled &&
        canCancelOrContinue &&
        subscription &&
        !subscription.cancelAtEnd,
      ),
      continue: billingEnabled && showContinueSection,
      // Seat ops are never blocked by a scheduled plan change: the unified
      // update rewrites the pending phase quantity instead.
      addSeat:
        billingEnabled &&
        subscription != null &&
        canManage &&
        canAddSeat(subscription),
    };
  }, [subscription, canManage, hasPaymentMethod, billingEnabled]);

  const timeZone = useResolvedTimezone();
  const activeUntil = (() => {
    if (!subscription) return null;
    if (isTrialing(subscription) && subscription.trialEndsAt) {
      return formatDateLong(subscription.trialEndsAt, locale, timeZone);
    }
    if (subscription.periodEnd) {
      return formatDateLong(subscription.periodEnd, locale, timeZone);
    }
    return null;
  })();

  const onPlanAction = useCallback(() => {
    if (dialogSub) setActiveDialog("plan");
  }, [dialogSub]);

  const onPaymentPortal = useCallback(() => {
    void actions.openPortal("payment");
  }, [actions]);

  const onAddCard = useCallback(() => {
    void actions.openPortal("payment_method_update");
  }, [actions]);

  const onCancelPortal = useCallback(() => {
    void actions.openCancelPortal();
  }, [actions]);

  const onContinuePlan = useCallback(async () => {
    const continued = await actions.continuePlan();
    if (continued) onSubChanged?.();
  }, [actions, onSubChanged]);

  const onOpenAddSeats = useCallback(() => {
    setActiveDialog("seats");
  }, []);

  const onReduceSeats = useCallback(
    async (requestedExtra: number) => {
      if (!subscription) return false;
      const currentExtra = Math.max(
        0,
        subscription.seats - subscription.included,
      );
      if (currentExtra <= 0) return false;
      const target = Math.max(
        minExtraSeats(subscription),
        clampReductionTarget(requestedExtra, currentExtra),
      );
      if (target >= currentExtra) return false;
      const reduced = await actions.reduceSeat(target, currentExtra - target);
      if (reduced) {
        setActiveDialog("none");
        onSubChanged?.();
      }
      return reduced;
    },
    [actions, onSubChanged, subscription],
  );

  const onConfirmAddSeats = useCallback(
    async (extraQty: number) => {
      if (!subscription) return false;

      const addedCount = seatsDelta(extraQty, subscription);
      const added = await actions.addSeat(extraQty, addedCount);
      if (added) {
        setActiveDialog("none");
        onSubChanged?.();
      }
      return added;
    },
    [actions, onSubChanged, subscription],
  );

  const onSelectPlan = useCallback(
    (selection: PlanSelection) =>
      selectPlan(selection, {
        subscription,
        hasPaymentMethod,
        intent: dialogIntent,
        currencyError: messages.updatePlanCurrencyError,
        updatePlan: actions.updatePlan,
        startCheckout: actions.startCheckout,
        openPortal: (intent) => {
          void actions.openPortal(intent);
        },
        onClose: () => setActiveDialog("none"),
        onSynced: onSubChanged,
      }),
    [
      actions,
      dialogIntent,
      hasPaymentMethod,
      messages.updatePlanCurrencyError,
      onSubChanged,
      subscription,
    ],
  );

  const onConvertToYearly = useCallback(
    async (selection: PlanSelection): Promise<boolean> => {
      if (!subscription || !canConvertToYearly(subscription)) return false;
      if (
        selection.interval !== "year" ||
        selection.planKey !== subscription.planKey ||
        selection.currency !== subscription.currency
      ) {
        return false;
      }

      const updated = await actions.updatePlan(selection);
      if (updated) onSubChanged?.();
      return updated;
    },
    [actions, onSubChanged, subscription],
  );

  const loadingPlanKey = actions.checkoutPlanKey ?? actions.updatePlanKey;

  const setDialogOpen = useCallback((open: boolean) => {
    setActiveDialog(open ? "plan" : "none");
  }, []);

  const setSeatOpen = useCallback((open: boolean) => {
    setActiveDialog(open ? "seats" : "none");
  }, []);

  return {
    ...actions,
    dialogSub,
    dialogIntent,
    dialogOpen: activeDialog === "plan",
    setDialogOpen,
    isSeatOpen: activeDialog === "seats",
    setSeatOpen,
    sections,
    activeUntil,
    onPlanAction,
    onPaymentPortal,
    onAddCard,
    onCancelPortal,
    onContinuePlan,
    onOpenAddSeats,
    onConfirmAddSeats,
    onReduceSeats,
    onSelectPlan,
    onConvertToYearly,
    loadingPlanKey,
  };
}
