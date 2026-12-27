/* @license Enterprise */

"use client";

import type { ReactNode } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";

import { sourceMessageText } from "@hvelv/shared/lib/i18n/msgTr";
import { formatStripeAmount } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { fetchPrivateS3Preview } from "@/features/billing/shared/billingClient.ts";
import { PRIVATE_S3_GRACE_DAYS } from "@/features/billing/shared/entitlements.ts";
import { formatDateLong } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import {
  usePrivateS3Actions,
  usePrivateS3Billing,
} from "./usePrivateS3Actions";

export { usePrivateS3Billing };

interface PrivateS3SectionProps {
  /** Reuse the billing state already loaded by the caller (avoids duplicate hooks). */
  billing?: ReturnType<typeof usePrivateS3Billing> | undefined;
  /** Called after a successful purchase/cancel so storage settings refresh too. */
  onChanged?: (() => void | Promise<unknown>) | undefined;
}

export function PrivateS3Section({
  billing,
  onChanged,
}: PrivateS3SectionProps) {
  const { t, i18n } = useLingui();
  const {
    busy,
    state,
    canManage,
    needsPlan,
    canBuy,
    canCancel,
    canReactivate,
    selectedCurrency,
    selectedInterval,
    priceAmount,
    priceLabel,
    privateS3,
    subscription,
    billingEnabled,
    isPending,
    canPreview,
    onBuy,
    onCancel,
    onPortal,
  } = usePrivateS3Actions({ billing, onChanged });

  const timeZone = useResolvedTimezone();
  const locale = normalizeLocale(i18n.locale);
  const formattedCancelAt = privateS3?.cancelAt
    ? formatDateLong(privateS3.cancelAt, locale, timeZone)
    : null;
  const formattedGraceEndsAt = privateS3?.graceEndsAt
    ? formatDateLong(privateS3.graceEndsAt, locale, timeZone)
    : null;
  const periodWord = selectedInterval === "year" ? t`year` : t`month`;
  const graceDays = PRIVATE_S3_GRACE_DAYS;
  const fileCount = privateS3?.existingFiles ?? 0;
  const planNote = needsPlan
    ? ` ${t`Start or continue a plan before changing Private S3 storage.`}`
    : "";

  const previewQuery = useQuery({
    queryKey: ["private-s3-preview", selectedCurrency, selectedInterval, state],
    queryFn: () =>
      fetchPrivateS3Preview(
        { currency: selectedCurrency, interval: selectedInterval },
        sourceMessageText,
      ),
    enabled: canPreview,
    retry: false,
  });

  if (isPending) {
    return (
      <Card className="gap-0 p-0!">
        <CardHeader
          className="flex flex-col gap-0 border-b py-2!"
          aria-busy="true"
        >
          <Skeleton className="h-4 w-36" aria-hidden="true" />
        </CardHeader>
        <CardFooter className="px-6 py-3">
          <Skeleton className="h-4 w-3/4" aria-hidden="true" />
        </CardFooter>
      </Card>
    );
  }
  if (!billingEnabled) {
    return (
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="text-base font-medium">
            {t`Private S3 storage`}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-6 py-4 text-xs">
          <p className="text-muted-foreground">
            {t`Billing is not configured in this environment. Private S3 storage is unavailable.`}
          </p>
        </CardContent>
      </Card>
    );
  }

  const buttonClass = "w-full shrink-0 sm:w-auto";

  const buyButton = (label: string) =>
    canManage && canBuy && priceAmount !== null ? (
      <Button
        size="sm"
        loading={busy}
        disabled={busy}
        onClick={() => void onBuy()}
        text={label}
        className={buttonClass}
      />
    ) : null;

  const portalButton = (label: string, primary = false) =>
    canManage ? (
      <Button
        variant={primary ? "default" : "outline"}
        size="sm"
        loading={busy}
        disabled={busy}
        onClick={() => void onPortal()}
        text={label}
        className={buttonClass}
      />
    ) : null;

  const cancelButton =
    canManage && canCancel ? (
      <Button
        variant="outline"
        size="sm"
        loading={busy}
        disabled={busy}
        onClick={() => void onCancel()}
        text={t`Cancel add-on`}
        className={buttonClass}
      />
    ) : null;

  const keepButton =
    canManage && canReactivate ? (
      <Button
        size="sm"
        loading={busy}
        disabled={busy}
        onClick={() => void onBuy()}
        text={t`Keep add-on`}
        className={buttonClass}
      />
    ) : null;

  let description: string;
  let action: ReactNode;

  if (state === "active") {
    description = t`Private S3 storage is active. Your connected bucket is in use for new uploads.`;
    action = (
      <>
        {portalButton(t`Manage payment`)}
        {cancelButton}
      </>
    );
  } else if (state === "cancel_at_period_end") {
    description = formattedCancelAt
      ? t`Private S3 storage ends on ${formattedCancelAt}. Your bucket is never deleted, and you will have ${graceDays} days of read-only access after it ends.`
      : t`Private S3 storage ends at the close of this billing period. Your bucket is never deleted, and you will have ${graceDays} days of read-only access after it ends.`;
    description = `${description}${planNote}`;
    action = keepButton;
  } else if (state === "past_due") {
    description = t`Private S3 storage is active, but your last payment failed. Update your payment method to keep using your own bucket.`;
    action = (
      <>
        {portalButton(t`Update payment`, true)}
        {cancelButton}
      </>
    );
  } else if (state === "expired_read_only") {
    description = formattedGraceEndsAt
      ? t`Private S3 storage has ended. Existing files stay readable until ${formattedGraceEndsAt}. Add Private S3 storage again to upload, or disconnect it below.`
      : t`Private S3 storage has ended and your workspace is in read-only mode. Add Private S3 storage again to upload, or disconnect it below.`;
    description = `${description}${planNote}`;
    action = buyButton(t`Add Private S3 storage`);
  } else {
    const previewAmount = previewQuery.data?.amountDue;
    const estimated =
      previewAmount != null && previewAmount > 0 && priceAmount !== null
        ? ` (${formatStripeAmount(previewAmount, selectedCurrency, i18n.locale)} ${t`today, prorated`})`
        : "";
    description = needsPlan
      ? t`Store new uploads in your own S3-compatible bucket (${priceLabel} per ${periodWord}). Start a plan first to add Private S3 storage.`
      : t`Store new uploads in your own S3-compatible bucket — ${priceLabel} per ${periodWord}${estimated}. Available on every plan.` +
        (subscription !== null && subscription.status === "trialing"
          ? ` ${t`No charge during your trial — billing starts when your plan does.`}`
          : "");
    action = buyButton(t`Add Private S3 storage`);
  }

  const footnote =
    fileCount > 0 && state !== "active" && state !== "past_due"
      ? plural(fileCount, {
          one: `You have # existing file in Hvelv. We don't move files — download/export and remove it before connecting, then upload again (ZIP upload keeps your folder structure).`,
          other: `You have # existing files in Hvelv. We don't move files — download/export and remove them before connecting, then upload again (ZIP upload keeps your folder structure).`,
        })
      : null;

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          {t`Private S3 storage`}
        </CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardFooter className="flex flex-col gap-2 px-6 py-3 md:flex-row md:items-center md:justify-between">
        <div className="text-muted-foreground text-xs">{footnote}</div>
        {action ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            {action}
          </div>
        ) : null}
      </CardFooter>
    </Card>
  );
}
