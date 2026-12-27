/* @license Enterprise */

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { sleep } from "@hvelv/shared/lib/abort";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";

import { syncBillingFromStripe } from "@/features/billing/shared/billingClient";
import {
  PAYMENT_RECOVERY_POLLING_INTERVAL_MS,
  waitForSubscriptionRecovery,
} from "@/features/billing/shared/subscriptions/card/paymentRecovery";
import type { SubscriptionPaymentAction } from "@/features/billing/shared/subscriptions/card/paymentSecret";
import {
  fetchBillingAccessStatus,
  fetchPaymentAction,
} from "@/features/billing/shared/subscriptions/paymentActionClient";
import { getStripe } from "@/features/billing/shared/subscriptions/stripeBrowser";

import { useBillingMsgs } from "./useBillingMsgs";

const cardClass = "border-border bg-card border py-0 shadow-sm";

type CompletableAction = SubscriptionPaymentAction & {
  paymentIntentType: "payment";
};

function isCompletableAction(
  action: SubscriptionPaymentAction | null,
): action is CompletableAction {
  return action?.paymentIntentType === "payment";
}

/** 3DS completion for live payment secrets; setup secrets defer to portal. */
export function PaymentActionSection({
  onCompleted,
}: {
  onCompleted?: (() => void) | undefined;
}) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const messages = useBillingMsgs();
  const router = useRouter();
  const [action, setAction] = useState<CompletableAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchPaymentAction()
      .then((result) => {
        if (!cancelled) {
          setAction(isCompletableAction(result) ? result : null);
        }
      })
      .catch(() => {
        // No resumable secret: the section simply has nothing to complete.
      });
    return () => {
      cancelled = true;
    };
    // Mount-only: BillingTab remounts this section with the subscription status as key.
  }, []);

  const complete = useCallback(async () => {
    if (!action || busy) return;
    setBusy(true);
    setError(null);
    try {
      const stripe = await getStripe();
      const result = await stripe.handleNextAction({
        clientSecret: action.clientSecret,
      });
      if ("error" in result && result.error) {
        setError(
          result.error.message ?? t`Could not complete the payment. Try again.`,
        );
        return;
      }
      // Poll until the subscription flips back to active; the paid
      // webhook usually lands inside the window.
      const recovery = await waitForSubscriptionRecovery({
        fetchBilling: fetchBillingAccessStatus,
        getSubscriptionStatus: (status) => status,
        waitBeforeAttempt: () => sleep(PAYMENT_RECOVERY_POLLING_INTERVAL_MS),
      });
      const synced = await syncBillingFromStripe(tr).catch(() => false);
      // The pre-sync poll can time out while the sync still reconciles:
      // re-read once before declaring failure.
      const afterSync = synced
        ? await fetchBillingAccessStatus().catch(() => null)
        : null;
      router.refresh();
      if (recovery.outcome !== "recovered" && afterSync !== "active") {
        setError(t`Could not complete the payment. Try again.`);
      } else {
        onCompleted?.();
      }
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : t`Could not complete the payment. Try again.`,
      );
    } finally {
      setBusy(false);
    }
  }, [action, busy, router, t, tr, onCompleted]);

  // Nothing completable in-product (incl. pending_update on an active
  // subscription or setup intents): render nothing rather than a dead card.
  if (!action) return null;

  return (
    <Card className={`${cardClass} border-caution/40`}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Badge variant="destructive" className="self-start">
            {messages.paymentIssueTitle}
          </Badge>
          <p className="text-muted-foreground text-sm">
            {messages.paymentIssueDescription}
          </p>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <Button
          variant="default"
          size="sm"
          onClick={() => void complete()}
          loading={busy}
          disabled={busy}
          text={busy ? messages.processing : messages.completePayment}
        />
      </CardContent>
    </Card>
  );
}
