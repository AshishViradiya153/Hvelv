/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  detectBillingCurrency,
  privateS3PriceAmount,
  privateS3PriceLabel,
} from "@hvelv/stripe/catalog";

import {
  fetchPortalUrl,
  postPrivateS3Add,
  postPrivateS3Cancel,
} from "@/features/billing/shared/billingClient.ts";
import type { PrivateS3View } from "@/features/billing/shared/types";
import { useOrgSubscription } from "@/features/organization";

/** One billing action in flight; drives consistent loading across all add-on buttons. */
export type PrivateS3Action = "buy" | "cancel" | "portal";

/** Billing-facing state for the Private S3 storage add-on (shared by Billing and Storage settings). */
export function usePrivateS3Billing(options?: {
  enabled?: boolean | undefined;
}) {
  const {
    subscription,
    privateS3,
    canManage,
    billingEnabled,
    isPending,
    refetch,
  } = useOrgSubscription({
    organizationId: undefined,
    accessOnly: true,
    enabled: options?.enabled ?? true,
  });
  const { i18n } = useLingui();
  const currency = privateS3?.currency ?? detectBillingCurrency();
  const interval =
    privateS3?.interval ??
    (subscription?.interval === "year" ? "year" : "month");
  const priceAmount = privateS3PriceAmount(currency, interval);
  const priceLabel = privateS3PriceLabel(currency, interval, i18n.locale);
  return {
    subscription,
    privateS3,
    canManage,
    billingEnabled,
    isPending,
    currency,
    interval,
    priceAmount,
    priceLabel,
    refetch,
  };
}

/** Shared billing state + actions for the Add-ons row and Storage settings card. */
export function usePrivateS3Actions(options?: {
  enabled?: boolean | undefined;
  billing?: ReturnType<typeof usePrivateS3Billing> | undefined;
  onChanged?: (() => void | Promise<unknown>) | undefined;
}) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const own = usePrivateS3Billing({ enabled: !options?.billing });
  const data = options?.billing ?? own;
  const [pendingAction, setPendingAction] = useState<PrivateS3Action | null>(
    null,
  );
  const busy = pendingAction !== null;
  const runAction = useCallback(
    async (action: PrivateS3Action, fn: () => Promise<void>) => {
      if (pendingAction !== null) return;
      setPendingAction(action);
      try {
        await fn();
      } finally {
        setPendingAction(null);
      }
    },
    [pendingAction],
  );
  const {
    subscription,
    privateS3,
    canManage,
    billingEnabled,

    currency,
    interval,
    refetch,
  } = data;

  const state: PrivateS3View["state"] = privateS3?.state ?? "locked";
  const selectedCurrency = privateS3?.currency ?? currency;
  const selectedInterval = privateS3?.interval ?? interval;
  const needsPlan =
    !subscription ||
    (subscription.status !== "active" && subscription.status !== "trialing") ||
    subscription.cancelAtEnd;
  const canBuy =
    !needsPlan &&
    (state === "locked" ||
      state === "disconnected" ||
      state === "expired_read_only");
  const canCancel = state === "active" || state === "past_due";
  const canReactivate = state === "cancel_at_period_end" && !needsPlan;

  const canPreview = billingEnabled && canBuy && canManage;

  const refresh = async () => {
    await refetch();
    if (options?.onChanged) await options.onChanged();
  };

  const onBuy = () =>
    runAction("buy", async () => {
      try {
        const result = await postPrivateS3Add(
          { currency: selectedCurrency, interval: selectedInterval },
          tr,
        );
        if (result.paymentRequired) {
          toast.info(
            t`Complete payment in Stripe to activate Private S3 storage.`,
          );
          try {
            const url = await fetchPortalUrl(tr, "payment");
            window.location.assign(url);
            return;
          } catch {
            await refresh();
          }
        } else {
          toast.success(t`Private S3 storage is now active.`);
        }
        await refresh();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t`Could not add Private S3 storage.`,
        );
      }
    });

  const onCancel = () =>
    runAction("cancel", async () => {
      try {
        await postPrivateS3Cancel(tr);
        toast.success(
          t`Private S3 storage will end at the close of this billing period.`,
        );
        await refresh();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t`Could not cancel Private S3 storage.`,
        );
      }
    });

  const onPortal = () =>
    runAction("portal", async () => {
      try {
        const url = await fetchPortalUrl(tr, "payment");
        window.location.assign(url);
      } catch {
        toast.error(t`Could not open the billing portal.`);
      }
    });

  return {
    ...data,
    canManage,
    busy,
    pendingAction,
    state,
    needsPlan,
    canBuy,
    canCancel,
    canReactivate,
    selectedCurrency,
    selectedInterval,
    canPreview,
    onBuy,
    onCancel,
    onPortal,
  };
}
