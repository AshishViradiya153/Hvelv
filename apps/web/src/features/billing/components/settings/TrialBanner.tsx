/* @license Enterprise */

"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  AlertCircle,
  CalendarClock,
  CreditCard,
} from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { usePlanLabels } from "@/features/billing/components/plans";
import {
  formatDateWithoutYear,
  isTrialEnded,
  isTrialing,
  trialNeedsCard,
  trialWillCancel,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { SubView } from "@/features/billing/shared/types";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import { useBillingMsgs } from "./useBillingMsgs";

interface TrialBannerProps {
  subscription: SubView;
  canManage: boolean;
  billingEnabled: boolean;
  busy: boolean;
  isLoading?: boolean | undefined;
  hasPaymentMethod: boolean | null;
  addCardLoading: boolean;
  continueLoading?: boolean | undefined;
  onAddCard: () => void;
  onContinuePlan?: (() => void) | undefined;
}

export function TrialBanner({
  subscription,
  canManage,
  billingEnabled,
  busy,
  isLoading = false,
  hasPaymentMethod,
  addCardLoading,
  continueLoading = false,
  onAddCard,
  onContinuePlan,
}: TrialBannerProps) {
  const { i18n } = useLingui();
  const { planLabels } = usePlanLabels();
  const messages = useBillingMsgs();
  const timeZone = useResolvedTimezone();

  const trialing = isTrialing(subscription);
  const expired = isTrialEnded(subscription);

  const planKey = subscription.planKey;
  if ((!trialing && !expired) || !subscription.trialEndsAt || !planKey) {
    return null;
  }

  const endsDate = formatDateWithoutYear(
    subscription.trialEndsAt,
    normalizeLocale(i18n.locale),
    timeZone,
  );
  const planLabel = planLabels[planKey];
  const StatusIcon = expired ? AlertCircle : CalendarClock;
  const endsInFuture =
    new Date(subscription.trialEndsAt).getTime() > Date.now();

  const needsCard = trialNeedsCard(subscription, hasPaymentMethod);
  const willCancel = trialWillCancel(subscription);
  const hasCard = hasPaymentMethod === true;

  const statusText = expired
    ? endsInFuture
      ? messages.trialEndedSubscribeShort(planLabel)
      : messages.trialEndedSubscribe(endsDate, planLabel)
    : willCancel
      ? messages.trialCancelBanner(endsDate, planLabel)
      : needsCard
        ? messages.trialAddCardBanner(endsDate, planLabel)
        : hasCard
          ? messages.trialHasCardBanner(endsDate, planLabel)
          : messages.trialActiveBanner(endsDate, planLabel);

  const showAddCard = billingEnabled && canManage && needsCard && !willCancel;
  const showContinue =
    billingEnabled &&
    canManage &&
    willCancel &&
    Boolean(onContinuePlan) &&
    !expired;
  const ctaLoading = showContinue ? continueLoading : addCardLoading;

  return (
    <div
      role="status"
      className={cn(
        "text-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs",
        expired
          ? "bg-destructive/10 border-destructive/30"
          : "bg-warning/10 border-warning/30",
      )}
    >
      <div
        className="flex min-w-0 items-center gap-1.5"
        aria-busy={isLoading || undefined}
      >
        <StatusIcon
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            expired ? "text-destructive" : "text-warning",
          )}
          aria-hidden
        />
        {isLoading ? (
          <Skeleton className="h-4 w-56" />
        ) : (
          <p className="leading-snug">{statusText}</p>
        )}
      </div>
      {showContinue ? (
        <Button
          type="button"
          variant="default"
          size="sm"
          text={ctaLoading ? messages.processing : messages.continueAction}
          loading={ctaLoading}
          disabled={isLoading || (busy && !ctaLoading)}
          className="h-7 shrink-0 gap-1 text-xs"
          onClick={onContinuePlan}
        />
      ) : null}
      {showAddCard ? (
        <Button
          type="button"
          variant="default"
          size="sm"
          text={ctaLoading ? messages.processing : messages.addCardDetailsCta}
          icon={<CreditCard className="size-3!" />}
          loading={ctaLoading}
          disabled={isLoading || (busy && !ctaLoading)}
          className="h-7 shrink-0 gap-1 text-xs"
          onClick={onAddCard}
        />
      ) : null}
    </div>
  );
}
