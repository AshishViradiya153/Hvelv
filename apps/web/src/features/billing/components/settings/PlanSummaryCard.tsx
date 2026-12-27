/* @license Enterprise */

"use client";

import { useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { getPlanByKey, type BillingInterval } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Calendar,
  RefreshCw,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import {
  PlanPriceDisplay,
  usePlanLabels,
} from "@/features/billing/components/plans";
import { PlanUpdateConfirm } from "@/features/billing/components/PlanUpdateConfirm";
import {
  canConvertToYearly,
  canOpenPlan,
  canUpdatePlan,
  isActive as checkActive,
  isPaidEnded as checkPaidEnded,
  isTrialEnded as checkTrialEnded,
  isTrialingNow as checkTrialing,
  statusLine as getStatusLine,
  isTrialFlow,
  trialHasCard,
  trialNeedsCard,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { PlanSelection, SubView } from "@/features/billing/shared/types";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import { useBillingMsgs } from "./useBillingMsgs";

interface PlanSummaryCardProps {
  subscription: SubView;
  canManage: boolean;
  onPlanAction: () => void;
  actionDisabled?: boolean | undefined;
  checkoutLoading?: boolean | undefined;
  hasPaymentMethod?: boolean | null | undefined;
  onConvertToYearly?:
    ((selection: PlanSelection) => Promise<boolean>) | undefined;
  convertToYearlyLoading?: boolean | undefined;
}

const STATUS_ICONS = {
  trial_ends: Calendar,
  trial_ended: Calendar,
  renews: RefreshCw,
} as const;

function SubscriptionStatusLine({
  icon: Icon,
  text,
  timeLeft,
  urgent,
}: {
  icon: LucideIcon;
  text: string;
  timeLeft?: string | null | undefined;
  urgent?: boolean | undefined;
}) {
  return (
    <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-2">
      <Icon className="text-muted-foreground h-4 w-4 shrink-0" />
      <p className="text-muted-foreground text-xs">
        <span className="text-foreground">{text}</span>
        {timeLeft ? (
          <>
            <span className="text-muted-foreground"> · </span>
            <span
              className={cn(
                "font-medium",
                urgent ? "text-primary" : "text-foreground",
              )}
            >
              {timeLeft}
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}

function YearlyConvertUpsell({
  disabled,
  title,
  actionLabel,
  onConvert,
}: {
  disabled: boolean;
  title: string;
  actionLabel: string;
  onConvert: () => void;
}) {
  return (
    <div className="border-border bg-primary/5 flex flex-col gap-2 rounded-lg border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-foreground min-w-0 text-xs font-medium">{title}</p>
      <Button
        variant="outline"
        size="sm"
        onClick={onConvert}
        disabled={disabled}
        text={actionLabel}
        className="h-7 shrink-0 self-start text-xs sm:self-auto"
      />
    </div>
  );
}

function PlanBadge({
  tone,
  children,
}: {
  tone: "primary" | "destructive";
  children: string;
}) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "primary"
          ? "bg-primary/10 text-primary"
          : "bg-destructive/10 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

function TrialEndedPrompt({ title, body }: { title: string; body: string }) {
  return (
    <div className="border-border bg-muted/30 rounded-lg border px-3 py-2">
      <p className="text-foreground text-sm font-medium">{title}</p>
      <p className="text-muted-foreground text-xs leading-relaxed">{body}</p>
    </div>
  );
}

function PlanSummaryDetails({
  isTrialEnded,
  statusLine,
  statusText,
  planTagline,
  trialEndedTitle,
  trialEndedBody,
  yearlyUpsell,
}: {
  isTrialEnded: boolean;
  statusLine: ReturnType<typeof getStatusLine>;
  statusText: string;
  planTagline: string;
  trialEndedTitle: string;
  trialEndedBody: string;
  yearlyUpsell?: ReactNode | undefined;
}) {
  if (isTrialEnded) {
    if (!statusLine) {
      return <TrialEndedPrompt title={trialEndedTitle} body={trialEndedBody} />;
    }

    const StatusIcon = STATUS_ICONS[statusLine.kind];
    return (
      <div className="flex flex-col gap-3">
        <SubscriptionStatusLine icon={StatusIcon} text={statusText} />
        <TrialEndedPrompt title={trialEndedTitle} body={trialEndedBody} />
      </div>
    );
  }

  return (
    <>
      <p className="text-muted-foreground text-xs">{planTagline}</p>
      {yearlyUpsell}
      {statusLine ? (
        <SubscriptionStatusLine
          icon={STATUS_ICONS[statusLine.kind]}
          text={statusText}
          timeLeft={statusLine.timeLeft}
          urgent={statusLine.urgent}
        />
      ) : null}
    </>
  );
}

export function PlanSummaryCard({
  subscription,
  canManage,
  onPlanAction,
  actionDisabled = false,
  checkoutLoading = false,
  hasPaymentMethod = null,
  onConvertToYearly,
  convertToYearlyLoading = false,
}: PlanSummaryCardProps) {
  const { i18n } = useLingui();
  const messages = useBillingMsgs();
  const { planNames, planTaglines } = usePlanLabels();
  const locale = normalizeLocale(i18n.locale);
  const timeZone = useResolvedTimezone();
  const [yearlyConfirmOpen, setYearlyConfirmOpen] = useState(false);
  const planKey = subscription.planKey;
  const trialing = checkTrialing(subscription);

  if (!planKey) return null;

  const plan = getPlanByKey(planKey);
  const interval: BillingInterval =
    subscription.interval === "year" ? "year" : "month";

  const active = checkActive(subscription);
  const trialEnded = checkTrialEnded(subscription);
  const paidEnded = checkPaidEnded(subscription);
  const onTrialPlan = isTrialFlow(subscription);
  const updating = canUpdatePlan(subscription);
  const canChangePlan = canOpenPlan(subscription);
  const showYearlyConvert =
    canManage &&
    canConvertToYearly(subscription) &&
    Boolean(onConvertToYearly) &&
    hasPaymentMethod === true;
  const needsCard = trialNeedsCard(subscription, hasPaymentMethod);
  const hasCard = trialHasCard(subscription, hasPaymentMethod);

  const yearlySelection: PlanSelection = {
    planKey,
    interval: "year",
    currency: subscription.currency,
  };

  const badgeLabel =
    interval === "year" ? messages.annualBadge : messages.monthlyBadge;

  const planTitle = onTrialPlan
    ? messages.trialPlanTitle(planKey)
    : planNames[planKey];

  const line = getStatusLine(subscription, locale, messages, timeZone);

  const statusText = line
    ? line.kind === "trial_ends"
      ? subscription.cancelAtEnd
        ? messages.cancelsOn(line.date)
        : messages.trialEndsOn(line.date)
      : line.kind === "trial_ended"
        ? messages.trialEndedOn(line.date)
        : subscription.cancelAtEnd
          ? messages.cancelsOn(line.date)
          : messages.autoRenewsOn(line.date)
    : "";

  const actionLabel = needsCard
    ? messages.viewPlansCta
    : updating || hasCard
      ? messages.updatePlan
      : messages.getPlanCta;

  const primaryLoading = !updating && !trialing && checkoutLoading;

  const yearlyUpsell = showYearlyConvert ? (
    <YearlyConvertUpsell
      disabled={actionDisabled || convertToYearlyLoading}
      title={messages.convertToYearlyTitle}
      actionLabel={messages.convertToYearlyCta}
      onConvert={() => setYearlyConfirmOpen(true)}
    />
  ) : null;

  return (
    <>
      <Card className="border-border bg-card border py-0 shadow-sm">
        <CardContent
          className={cn(
            "flex flex-col gap-4 p-6 sm:flex-row sm:justify-between",
            trialEnded || paidEnded ? "sm:items-start" : "sm:items-center",
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-lg font-semibold">{planTitle}</p>
              {trialEnded ? (
                <PlanBadge tone="destructive">
                  {messages.expiredBadge}
                </PlanBadge>
              ) : null}
              {paidEnded ? (
                <PlanBadge tone="destructive">
                  {messages.subscriptionEndedBadge}
                </PlanBadge>
              ) : null}
              {active || trialing ? (
                <PlanBadge tone="primary">{badgeLabel}</PlanBadge>
              ) : null}
              {active || trialing ? (
                <PlanPriceDisplay
                  plan={plan}
                  currency={subscription.currency}
                  interval={interval}
                  perMonthLabel={messages.perMonth}
                  perYearLabel={messages.perYear}
                  variant="inline"
                />
              ) : null}
            </div>
            <PlanSummaryDetails
              isTrialEnded={trialEnded || paidEnded}
              statusLine={line}
              statusText={statusText}
              planTagline={
                paidEnded
                  ? messages.subscriptionEndedPromptBody
                  : planTaglines[planKey]
              }
              trialEndedTitle={
                paidEnded
                  ? messages.subscriptionEndedTitle
                  : messages.trialEndedPromptTitle
              }
              trialEndedBody={
                paidEnded
                  ? messages.subscriptionEndedPromptBody
                  : messages.trialEndedPromptBody
              }
              yearlyUpsell={yearlyUpsell}
            />
          </div>
          {canManage && canChangePlan ? (
            <div className="flex shrink-0 flex-col gap-2 sm:pt-0.5">
              <Button
                variant="outline"
                size="sm"
                onClick={onPlanAction}
                disabled={actionDisabled || primaryLoading}
                loading={primaryLoading}
                text={primaryLoading ? messages.processing : actionLabel}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
      {showYearlyConvert ? (
        <PlanUpdateConfirm
          open={yearlyConfirmOpen}
          selection={yearlySelection}
          loading={convertToYearlyLoading}
          isTrialing={trialing}
          onOpenChange={(open) => {
            if (convertToYearlyLoading) return;
            setYearlyConfirmOpen(open);
          }}
          onConfirm={() => {
            void onConvertToYearly?.(yearlySelection).then((ok) => {
              if (ok) setYearlyConfirmOpen(false);
            });
          }}
        />
      ) : null}
    </>
  );
}
