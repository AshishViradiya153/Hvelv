/* @license Enterprise */

"use client";

import { useCallback } from "react";

import type { PlanKey } from "@hvelv/stripe/catalog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Spinner } from "@hvelv/ui/components/spinner";

import { PlanChangeDialog } from "@/features/billing/components/PlanChangeDialog";
import { usePlanMsgs } from "@/features/billing/components/plans";
import { useBillingMsgs } from "@/features/billing/components/settings/useBillingMsgs";
import { useStripeActions } from "@/features/billing/hooks/useStripeActions";
import {
  dialogSize,
  plansAtLeast,
  type PlanHighlight,
} from "@/features/billing/shared/plans/planUi.ts";
import { selectPlan } from "@/features/billing/shared/plans/selectPlan.ts";
import { resolvePlanLimitView } from "@/features/billing/shared/subscriptions/planLimitView.ts";
import type { PlanSelection } from "@/features/billing/shared/types";
import { useOrgSubscription } from "@/features/organization";

interface PlanLimitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  recPlanKey: PlanKey;
  resource?: PlanHighlight | undefined;
}

export function PlanLimitDialog({
  open,
  onOpenChange,
  organizationSlug,
  recPlanKey,
  resource,
}: PlanLimitDialogProps) {
  const planKeys = plansAtLeast(recPlanKey);
  const {
    subscription,
    billingEnabled,
    hasPaymentMethod,
    isPending: subIsPending,
    refetch,
  } = useOrgSubscription({
    organizationSlug,
    enabled: open,
  });
  const messages = useBillingMsgs();
  const planMsgs = usePlanMsgs();
  const stripe = useStripeActions(billingEnabled, messages);

  const view = resolvePlanLimitView({ open, subIsPending, subscription });
  const intent = view.kind === "plans" ? view.intent : "subscribe";
  const loadingPlanKey = stripe.checkoutPlanKey ?? stripe.updatePlanKey;

  const onSelectPlan = useCallback(
    (selection: PlanSelection) =>
      selectPlan(selection, {
        subscription,
        hasPaymentMethod,
        intent,
        currencyError: messages.updatePlanCurrencyError,
        loadErrorMessage: messages.loadError,
        paymentIssueMessage: messages.paymentIssueDescription,
        updatePlan: stripe.updatePlan,
        startCheckout: stripe.startCheckout,
        openPortal: (portalIntent) => {
          void stripe.openPortal(portalIntent);
        },
        onClose: () => onOpenChange(false),
        onSynced: async () => {
          await refetch();
        },
      }),
    [
      hasPaymentMethod,
      intent,
      messages.loadError,
      messages.paymentIssueDescription,
      messages.updatePlanCurrencyError,
      refetch,
      onOpenChange,
      stripe,
      subscription,
    ],
  );

  if (open && view.kind === "loading") {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          size={dialogSize(planKeys.length)}
          className="max-h-[min(95vh,920px)] overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">{planMsgs.title}</DialogTitle>
          <DialogDescription className="sr-only">
            {planMsgs.planDialogDescription}
          </DialogDescription>
          <div className="flex min-h-48 items-center justify-center px-6 py-12">
            <Spinner className="text-muted-foreground h-5 w-5" aria-hidden />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (view.kind !== "plans") return null;

  return (
    <PlanChangeDialog
      open={open}
      onOpenChange={onOpenChange}
      subscription={view.subscription}
      intent={intent}
      planKeys={planKeys}
      recPlanKey={recPlanKey}
      highlight={resource}
      loadingPlanKey={loadingPlanKey}
      onSelectPlan={onSelectPlan}
    />
  );
}
