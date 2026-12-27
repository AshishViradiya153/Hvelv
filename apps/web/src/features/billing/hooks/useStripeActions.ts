/* @license Enterprise */

"use client";

import { useCallback, useMemo, useReducer, useRef, type Dispatch } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type { PlanKey } from "@hvelv/stripe/catalog";

import {
  fetchPortalUrl,
  postAddSeat,
  postCheckout,
  postContinuePlan,
  postPlanUpdate,
  postReduceSeats,
} from "@/features/billing/shared/billingClient.ts";
import type {
  PlanSelection,
  PortalIntent,
} from "@/features/billing/shared/types";
import { ApiRequestError } from "@/lib/api/clientErrors";

export type StripeMsgs = {
  billingDisabled: string;
  portalError: string;
  checkoutError: string;
  updatePlanError: string;
  updatePlanCurrencyError: string;
  updatePlanSuccess: string;
  updatePlanDeferred: string;
  updatePlanPaymentIssue: string;
  popupBlocked: string;
  addSeatError: string;
  addSeatSuccess: (count: number) => string;
  reduceSeatSuccess: (count: number) => string;
  addSeatPaymentIssue: string;
  seatPaymentPending: string;
  continuePlanError: string;
  continuePlanSuccess: string;
};

type Loading =
  | { kind: "idle" }
  | { kind: "portal"; intent: PortalIntent }
  | { kind: "checkout"; planKey: PlanKey }
  | { kind: "update"; planKey: PlanKey }
  | { kind: "addSeat" }
  | { kind: "reduceSeat" }
  | { kind: "continue" };

type LoadingAction =
  | { type: "start"; loading: Exclude<Loading, { kind: "idle" }> }
  | { type: "end" };

type StripeUi = {
  busy: boolean;
  payPortalLoading: boolean;
  addCardLoading: boolean;
  cancelPortalLoading: boolean;
  continueLoading: boolean;
  checkoutPlanKey: PlanKey | null;
  updatePlanKey: PlanKey | null;
  addSeatLoading: boolean;
  reduceSeatLoading: boolean;
};

function loadingReducer(_state: Loading, action: LoadingAction): Loading {
  if (action.type === "start") return action.loading;
  return { kind: "idle" };
}

function toUi(loading: Loading): StripeUi {
  const busy = loading.kind !== "idle";

  return {
    busy,
    payPortalLoading: loading.kind === "portal" && loading.intent === "payment",
    addCardLoading:
      loading.kind === "portal" && loading.intent === "payment_method_update",
    cancelPortalLoading:
      loading.kind === "portal" && loading.intent === "cancel",
    continueLoading: loading.kind === "continue",
    checkoutPlanKey: loading.kind === "checkout" ? loading.planKey : null,
    updatePlanKey: loading.kind === "update" ? loading.planKey : null,
    addSeatLoading: loading.kind === "addSeat",
    reduceSeatLoading: loading.kind === "reduceSeat",
  };
}

async function openStripeUrl(fetchUrl: () => Promise<string>): Promise<void> {
  const url = await fetchUrl();
  const tab = window.open(url, "_blank");
  if (!tab) {
    throw new Error("POPUP_BLOCKED");
  }
  tab.opener = null;
}

async function redirectToStripeUrl(
  fetchUrl: () => Promise<string>,
): Promise<void> {
  const url = await fetchUrl();
  window.location.assign(url);
}

function actionError(
  error: unknown,
  fallback: string,
  popupBlocked: string,
  codeMessage: (code: string) => string | null,
): string {
  if (error instanceof Error && error.message === "POPUP_BLOCKED") {
    return popupBlocked;
  }
  if (error instanceof ApiRequestError) {
    const localized = error.code ? codeMessage(error.code) : null;
    if (localized) return localized;
    // Unknown server codes stay generic instead of leaking English copy.
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

type InFlight = { current: boolean };

type RunResult<T> = { started: true; value: T } | { started: false };

/** React state updates lag a click, so the ref dedupes same-tick actions. */
async function runAction<T>(
  dispatch: Dispatch<LoadingAction>,
  inFlight: InFlight,
  loading: Exclude<Loading, { kind: "idle" }>,
  run: () => Promise<T>,
): Promise<RunResult<T>> {
  if (inFlight.current) return { started: false };
  inFlight.current = true;
  dispatch({ type: "start", loading });
  try {
    return { started: true, value: await run() };
  } finally {
    inFlight.current = false;
    dispatch({ type: "end" });
  }
}

export function useStripeActions(
  billingEnabled: boolean,
  messages: StripeMsgs,
) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const [loading, dispatch] = useReducer(loadingReducer, { kind: "idle" });
  const inFlight = useRef(false);
  const ui = toUi(loading);

  const codeMessage = useCallback(
    (code: string): string | null => {
      switch (code) {
        case "billing.subscription_exists":
          return t`This organization already has a subscription. Refresh the billing page.`;
        case "billing.trial_checkout_unavailable":
          return t`Finish billing on the Billing page - update your trial plan or add a card. Checkout starts after the trial ends.`;
        case "billing.checkout_unavailable":
          return t`Checkout is not available for the current subscription state.`;
        case "billing.currency_change":
          return t`Currency cannot be changed on an active subscription.`;
        case "billing.seat_count_invalid":
          return t`Choose a different extra seat count.`;
        case "billing.seat_requires_active":
          return t`An active subscription or a trial with a card is required to change seats.`;
        case "billing.seat_unavailable":
          return t`Adding seats is unavailable for this plan. Please contact support.`;
        case "billing.invalid_seat_request":
          return t`Invalid add seat request.`;
        case "billing.pending_update":
          return t`Complete the pending payment before changing the plan.`;
        case "billing.payment_action_required":
          return t`Complete the pending payment before changing seats.`;
        case "billing.trial_limit_reached":
          return t`You have reached the limit of active trials. Finish or cancel one before starting another.`;
        case "billing.trial_requires_card":
          return t`You already have a trial running. Add a card to start another trial.`;
        case "billing.catalog_price_unknown":
          return t`Your subscription uses a price that is not in the active catalog. Please contact support.`;
        default:
          return null;
      }
    },
    [t],
  );

  const guardBilling = useCallback(() => {
    if (billingEnabled) return true;
    toast.info(messages.billingDisabled);
    return false;
  }, [billingEnabled, messages.billingDisabled]);

  const openPortal = useCallback(
    async (intent: PortalIntent = "payment") => {
      if (!guardBilling()) return;

      const sameTab = intent === "payment_method_update";

      try {
        const result = await runAction(
          dispatch,
          inFlight,
          { kind: "portal", intent },
          () =>
            sameTab
              ? redirectToStripeUrl(() => fetchPortalUrl(tr, intent))
              : openStripeUrl(() => fetchPortalUrl(tr, intent)),
        );
        if (!result.started) return;
      } catch (error) {
        toast.error(
          actionError(
            error,
            messages.portalError,
            messages.popupBlocked,
            codeMessage,
          ),
        );
      }
    },
    [codeMessage, guardBilling, messages, tr],
  );

  const openCancelPortal = useCallback(() => {
    void openPortal("cancel");
  }, [openPortal]);

  const continuePlan = useCallback(async () => {
    if (!guardBilling()) return false;

    try {
      const result = await runAction(
        dispatch,
        inFlight,
        { kind: "continue" },
        () => postContinuePlan(tr),
      );
      if (!result.started) return false;
      toast.success(messages.continuePlanSuccess);
      return true;
    } catch (error) {
      toast.error(
        actionError(
          error,
          messages.continuePlanError,
          messages.popupBlocked,
          codeMessage,
        ),
      );
      return false;
    }
  }, [codeMessage, guardBilling, messages, tr]);

  const startCheckout = useCallback(
    async (selection: PlanSelection): Promise<boolean> => {
      if (!guardBilling()) return false;

      const { planKey, interval, currency } = selection;

      try {
        const action = await runAction(
          dispatch,
          inFlight,
          { kind: "checkout", planKey },
          () => postCheckout({ planKey, interval, currency }, tr),
        );
        if (!action.started) return false;

        const tab = window.open(action.value.url, "_blank");
        if (!tab) {
          throw new Error("POPUP_BLOCKED");
        }
        tab.opener = null;
        return true;
      } catch (error) {
        toast.error(
          actionError(
            error,
            messages.checkoutError,
            messages.popupBlocked,
            codeMessage,
          ),
        );
        return false;
      }
    },
    [codeMessage, guardBilling, messages, tr],
  );

  const updatePlan = useCallback(
    async (selection: PlanSelection) => {
      if (!guardBilling()) return false;

      const { planKey, interval, currency } = selection;

      try {
        const action = await runAction(
          dispatch,
          inFlight,
          { kind: "update", planKey },
          () => postPlanUpdate({ planKey, interval, currency }, tr),
        );
        if (!action.started) return false;
        if (action.value.deferred) {
          toast.info(messages.updatePlanDeferred);
        } else if (action.value.paymentRequired) {
          toast.error(messages.updatePlanPaymentIssue);
        } else {
          toast.success(messages.updatePlanSuccess);
        }
        return true;
      } catch (error) {
        toast.error(
          actionError(
            error,
            messages.updatePlanError,
            messages.popupBlocked,
            codeMessage,
          ),
        );
        return false;
      }
    },
    [codeMessage, guardBilling, messages, tr],
  );

  const addSeat = useCallback(
    async (extraSeatQty: number, seatsAdded: number) => {
      if (!guardBilling()) return false;

      try {
        const action = await runAction(
          dispatch,
          inFlight,
          { kind: "addSeat" },
          () => postAddSeat(extraSeatQty, tr),
        );
        if (!action.started) return false;
        if (action.value.pendingUpdate) {
          toast.info(messages.seatPaymentPending);
        } else if (action.value.paymentRequired) {
          toast.error(messages.addSeatPaymentIssue);
        } else {
          toast.success(messages.addSeatSuccess(seatsAdded));
        }
        return true;
      } catch (error) {
        toast.error(
          actionError(
            error,
            messages.addSeatError,
            messages.popupBlocked,
            codeMessage,
          ),
        );
        return false;
      }
    },
    [codeMessage, guardBilling, messages, tr],
  );

  const reduceSeat = useCallback(
    async (extraSeatQty: number, seatsRemoved: number) => {
      if (!guardBilling()) return false;

      try {
        const action = await runAction(
          dispatch,
          inFlight,
          { kind: "reduceSeat" },
          () => postReduceSeats(extraSeatQty, tr),
        );
        if (!action.started) return false;
        if (action.value.pendingUpdate) {
          toast.info(messages.seatPaymentPending);
        } else {
          toast.success(messages.reduceSeatSuccess(seatsRemoved));
        }
        return true;
      } catch (error) {
        toast.error(
          actionError(
            error,
            messages.addSeatError,
            messages.popupBlocked,
            codeMessage,
          ),
        );
        return false;
      }
    },
    [codeMessage, guardBilling, messages, tr],
  );

  return {
    ...ui,
    openPortal,
    openCancelPortal,
    continuePlan,
    startCheckout,
    updatePlan,
    addSeat,
    reduceSeat,
  };
}
