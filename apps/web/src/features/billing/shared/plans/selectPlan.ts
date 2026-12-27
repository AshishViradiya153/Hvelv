import { toast } from "sonner";

import {
  canOpenPlan,
  canStartCheckout,
  isPayDue,
  isSamePlan,
  isTrialing,
  trialNeedsCard,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type {
  PlanIntent,
  PlanSelection,
  PortalIntent,
  SubView,
} from "@/features/billing/shared/types";

type SelectPlanDeps = {
  subscription: SubView | null;
  hasPaymentMethod: boolean | null;
  intent: PlanIntent;
  currencyError: string;
  updatePlan: (selection: PlanSelection) => Promise<boolean>;
  startCheckout: (selection: PlanSelection) => Promise<boolean>;
  openPortal: (intent: PortalIntent) => void;
  onClose: () => void;
  onSynced?: (() => void | Promise<void>) | undefined;
  /** Existing translated copy for states where no billing action can start. */
  loadErrorMessage?: string | undefined;
  paymentIssueMessage?: string | undefined;
};

export async function selectPlan(
  selection: PlanSelection,
  deps: SelectPlanDeps,
): Promise<boolean> {
  const {
    subscription,
    hasPaymentMethod,
    intent,
    currencyError,
    updatePlan,
    startCheckout,
    openPortal,
    onClose,
    onSynced,
    loadErrorMessage,
    paymentIssueMessage,
  } = deps;

  const notify = (message: string | undefined) => {
    if (message) toast.error(message);
  };

  if (subscription && selection.currency !== subscription.currency) {
    if (intent === "update" || trialNeedsCard(subscription, hasPaymentMethod)) {
      toast.error(currencyError);
      return false;
    }
  }

  // Null card on a trial is unknown: refetch, never start a rejected checkout.
  if (subscription && isTrialing(subscription) && hasPaymentMethod === null) {
    notify(loadErrorMessage);
    await onSynced?.();
    return false;
  }

  // Unopenable subscriptions go to the portal, never to a rejected checkout.
  // Exception: incomplete/no-plan rows can start a fresh checkout, so a
  // subscribe intent must fall through instead of dead-ending in the portal.
  const openable: boolean = canOpenPlan(subscription);
  const canSubscribe = intent === "subscribe" && canStartCheckout(subscription);
  if (subscription && !openable && !canSubscribe) {
    if (subscription.stripeCustomerId) {
      if (isPayDue(subscription)) notify(paymentIssueMessage);
      openPortal("payment");
      onClose();
      return true;
    }
    notify(loadErrorMessage);
    return false;
  }

  if (trialNeedsCard(subscription, hasPaymentMethod) && subscription) {
    // Ended cardless trial: go straight to the card portal.
    const canSwitchTrialPlan =
      (subscription.status === "trialing" ||
        subscription.status === "active") &&
      !isSamePlan(subscription, selection.planKey, selection.interval);
    if (canSwitchTrialPlan) {
      const updated = await updatePlan(selection);
      if (!updated) return false;
      await onSynced?.();
    }
    onClose();
    openPortal("payment_method_update");
    return true;
  }

  if (intent === "update") {
    const updated = await updatePlan(selection);
    if (updated) {
      onClose();
      await onSynced?.();
    }
    return updated;
  }

  const opened = await startCheckout(selection);
  if (opened) onClose();
  return opened;
}
