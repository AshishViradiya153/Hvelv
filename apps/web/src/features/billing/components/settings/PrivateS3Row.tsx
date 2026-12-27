/* @license Enterprise */

"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import { formatDateLong } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import {
  usePrivateS3Actions,
  usePrivateS3Billing,
} from "./usePrivateS3Actions";

interface PrivateS3RowProps {
  billing?: ReturnType<typeof usePrivateS3Billing> | undefined;
  /** Called after purchase/cancel so the Billing page refreshes. */
  onChanged?: (() => void | Promise<unknown>) | undefined;
}

/** Second Add-ons row on the Billing page (Extra seats + Private S3 storage). */
export function PrivateS3Row({ billing, onChanged }: PrivateS3RowProps) {
  const { t, i18n } = useLingui();
  const {
    busy,
    state,
    needsPlan,
    canManage,
    canBuy,
    canCancel,
    canReactivate,
    billingEnabled,
    isPending,
    priceLabel,
    privateS3,
    subscription,
    selectedInterval,
    onBuy,
    onCancel,
    onPortal,
  } = usePrivateS3Actions({ billing, onChanged });
  const timeZone = useResolvedTimezone();
  const locale = normalizeLocale(i18n.locale);

  if (!billingEnabled || isPending) return null;

  const periodWord = selectedInterval === "year" ? t`year` : t`month`;
  const formattedCancelAt = privateS3?.cancelAt
    ? formatDateLong(privateS3.cancelAt, locale, timeZone)
    : null;
  const formattedGraceEndsAt = privateS3?.graceEndsAt
    ? formatDateLong(privateS3.graceEndsAt, locale, timeZone)
    : null;

  let summary: string;
  let action: ReactNode;

  if (state === "active") {
    summary = t`Active · ${priceLabel} per ${periodWord}`;
    action = canManage ? (
      <>
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => void onPortal()}
          text={t`Manage`}
          className="w-full shrink-0 sm:w-auto"
        />
        {canCancel ? (
          <Button
            variant="outline"
            size="sm"
            loading={busy}
            disabled={busy}
            onClick={() => void onCancel()}
            text={t`Cancel`}
            className="w-full shrink-0 sm:w-auto"
          />
        ) : null}
      </>
    ) : null;
  } else if (state === "cancel_at_period_end") {
    summary = formattedCancelAt
      ? t`Ends on ${formattedCancelAt} · ${priceLabel} per ${periodWord}`
      : t`Ends at period end · ${priceLabel} per ${periodWord}`;
    action =
      canManage && canReactivate ? (
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => void onBuy()}
          text={t`Keep add-on`}
          className="w-full shrink-0 sm:w-auto"
        />
      ) : null;
  } else if (state === "past_due") {
    summary = t`Payment issue · Update your payment method`;
    action = canManage ? (
      <Button
        variant="outline"
        size="sm"
        loading={busy}
        disabled={busy}
        onClick={() => void onPortal()}
        text={t`Update payment`}
        className="w-full shrink-0 sm:w-auto"
      />
    ) : null;
  } else if (state === "expired_read_only") {
    summary = formattedGraceEndsAt
      ? t`Read-only until ${formattedGraceEndsAt} · ${priceLabel} per ${periodWord}`
      : t`Read-only · ${priceLabel} per ${periodWord}`;
    action =
      canManage && canBuy ? (
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => void onBuy()}
          text={t`Restore`}
          className="w-full shrink-0 sm:w-auto"
        />
      ) : null;
  } else {
    summary = needsPlan
      ? t`${priceLabel} per ${periodWord} · Start a plan to add`
      : subscription !== null && subscription.status === "trialing"
        ? t`${priceLabel} per ${periodWord} · Free during your trial`
        : t`${priceLabel} per ${periodWord} · Available on every plan`;
    action =
      canManage && canBuy ? (
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => void onBuy()}
          text={t`Add`}
          className="w-full shrink-0 sm:w-auto"
        />
      ) : null;
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{t`Private S3 storage`}</p>
        <p className="text-muted-foreground text-sm">{summary}</p>
      </div>
      {action ? (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
          {action}
        </div>
      ) : null}
    </div>
  );
}
