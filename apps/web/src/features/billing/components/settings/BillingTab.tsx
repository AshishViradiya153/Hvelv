/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  recommendedPlanForTrial,
  recommendedPlanForUpdate,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { PlanChangeDialog } from "@/features/billing/components";
import {
  ComparePlanTrigger,
  usePlanLabels,
} from "@/features/billing/components/plans";
import { useBillingTab } from "@/features/billing/hooks/useBillingTab";
import {
  releaseScheduledPlan,
  syncBillingFromStripe,
} from "@/features/billing/shared/billingClient.ts";
import {
  actionDisabled,
  buildPlanSelection,
} from "@/features/billing/shared/plans/planUi.ts";
import {
  formatDateLong,
  isNoPlan,
  showSummary,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type {
  InvoiceView,
  PlanSelection,
  SubView,
} from "@/features/billing/shared/types";
import { startOnboarding } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import { AddSeatsDialog } from "./AddSeatsDialog";
import {
  AddonsSection,
  CancelSection,
  ContinueSection,
  InvoicesSection,
  NoPlanSection,
  PaymentIssueSection,
  PaymentSection,
} from "./BillingSections";
import { PaymentActionSection } from "./PaymentActionSection";
import { PlanSummaryCard } from "./PlanSummaryCard";
import { TrialBanner } from "./TrialBanner";
import { useBillingMsgs } from "./useBillingMsgs";

const EMPTY_INVOICES: InvoiceView[] = [];
const EMPTY_INVOICE_YEARS: number[] = [];

interface BillingTabProps {
  subscription: SubView | null;
  loading: boolean;
  error: unknown;
  canManage: boolean;
  onRetry: () => void;
  organizationId?: string | undefined;
  invoices?: InvoiceView[] | undefined;
  invoiceYears?: number[] | undefined;
  grandfatheredFeatures?:
    | {
        customDomainLinks: number;
        indexFileLinks: number;
        notificationLinks: number;
      }
    | null
    | undefined;
  invoicesHasMore?: boolean | undefined;
  onLoadMoreInvoices?: (() => void) | undefined;
  invoiceLoadFailed?: boolean | undefined;
  subscriptionLoadFailed?: boolean | undefined;
  billingEnabled?: boolean | undefined;
  hasPaymentMethod?: boolean | null | undefined;
  onSubChanged?: (() => void) | undefined;
}

function BillingErrorState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <Card className="border-border border py-0">
      <CardContent className="flex flex-col items-start gap-3 p-6">
        <p className="text-muted-foreground text-sm">{message}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          text={retryLabel}
        />
      </CardContent>
    </Card>
  );
}

function BillingLoadingState() {
  return (
    <Card className="border-border border py-0">
      <CardContent className="flex flex-col gap-3 p-6" aria-busy="true">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-20 w-full" />
      </CardContent>
    </Card>
  );
}

function PausedSubscriptionSection({
  canManage,
  messages,
  loading,
  disabled,
  onManage,
}: {
  canManage: boolean;
  messages: ReturnType<typeof useBillingMsgs>;
  loading: boolean;
  disabled: boolean;
  onManage: () => void;
}) {
  return (
    <Card className="border-border bg-card border py-0 shadow-sm">
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">
            {messages.subscriptionEndedTitle}
          </p>
          <p className="text-muted-foreground text-sm">
            {messages.paymentDescription}
          </p>
        </div>
        {canManage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onManage}
            loading={loading}
            disabled={disabled || loading}
            text={loading ? messages.processing : messages.manageInStripe}
            className="shrink-0"
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

function BillingPrimarySection({
  subscription,
  canManage,
  messages,
  isLoading = false,
  planActionDisabled = false,
  payPortalLoading,
  payActionDisabled = false,
  organizationId,
  billingEnabled,
  onOpenPortal,
  onPlanAction,
  checkoutLoading,
  hasPaymentMethod = null,
  onContinueSetup,
  onConvertToYearly,
  convertToYearlyLoading = false,
}: {
  subscription: SubView | null;
  canManage: boolean;
  messages: ReturnType<typeof useBillingMsgs>;
  isLoading?: boolean | undefined;
  planActionDisabled?: boolean | undefined;
  payPortalLoading: boolean;
  payActionDisabled?: boolean | undefined;
  organizationId?: string | undefined;
  billingEnabled: boolean;
  onOpenPortal: () => void;
  onPlanAction: () => void;
  checkoutLoading?: boolean | undefined;
  hasPaymentMethod?: boolean | null | undefined;
  onContinueSetup: () => void;
  onConvertToYearly?:
    ((selection: PlanSelection) => Promise<boolean>) | undefined;
  convertToYearlyLoading?: boolean | undefined;
}) {
  if (subscription && showSummary(subscription)) {
    return (
      <PlanSummaryCard
        subscription={subscription}
        canManage={canManage}
        onPlanAction={onPlanAction}
        actionDisabled={isLoading || planActionDisabled}
        checkoutLoading={checkoutLoading}
        hasPaymentMethod={hasPaymentMethod}
        onConvertToYearly={onConvertToYearly}
        convertToYearlyLoading={convertToYearlyLoading}
      />
    );
  }

  if (
    subscription?.status === "past_due" ||
    subscription?.status === "unpaid"
  ) {
    return (
      <PaymentIssueSection
        canManage={canManage}
        loading={isLoading || payPortalLoading}
        disabled={isLoading || payActionDisabled}
        onManage={onOpenPortal}
      />
    );
  }

  if (subscription?.status === "paused") {
    return (
      <PausedSubscriptionSection
        canManage={canManage}
        messages={messages}
        loading={isLoading || payPortalLoading}
        disabled={isLoading || payActionDisabled}
        onManage={onOpenPortal}
      />
    );
  }

  if (isNoPlan(subscription)) {
    return (
      <NoPlanSection
        canManage={canManage && Boolean(organizationId) && billingEnabled}
        actionLabel={messages.startTrialCta}
        actionDisabled={isLoading || planActionDisabled}
        onAction={onContinueSetup}
      />
    );
  }

  return (
    <NoPlanSection
      canManage={canManage}
      actionLabel={messages.getPlanCta}
      disabled
    />
  );
}

export function BillingTab({
  subscription,
  loading,
  error,
  canManage,
  onRetry,
  organizationId,
  invoices = EMPTY_INVOICES,
  invoiceYears = EMPTY_INVOICE_YEARS,
  billingEnabled = false,
  hasPaymentMethod = null,
  grandfatheredFeatures = null,
  invoicesHasMore = false,
  onLoadMoreInvoices,
  invoiceLoadFailed = false,
  subscriptionLoadFailed = false,
  onSubChanged,
}: BillingTabProps) {
  const messages = useBillingMsgs();
  const { planNames } = usePlanLabels();
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const timeZone = useResolvedTimezone();
  const [syncing, setSyncing] = useState(false);
  const [releasingSchedule, setReleasingSchedule] = useState(false);

  const onReleaseSchedule = useCallback(
    async (dimension: "plan" | "interval" | "all") => {
      setReleasingSchedule(true);
      try {
        const released = await releaseScheduledPlan(tr, dimension);
        if (released) {
          toast.success(messages.scheduleReleased);
          onSubChanged?.();
        }
      } catch {
        toast.error(messages.scheduleReleaseError);
      } finally {
        setReleasingSchedule(false);
      }
    },
    [
      messages.scheduleReleaseError,
      messages.scheduleReleased,
      onSubChanged,
      tr,
    ],
  );

  const onSyncFromStripe = useCallback(async () => {
    setSyncing(true);
    try {
      const synced = await syncBillingFromStripe(tr);
      if (synced) {
        toast.success(messages.syncSuccess);
        onSubChanged?.();
      } else {
        toast.info(messages.syncNoSubscription);
      }
    } catch {
      toast.error(messages.syncError);
    } finally {
      setSyncing(false);
    }
  }, [
    messages.syncError,
    messages.syncNoSubscription,
    messages.syncSuccess,
    onSubChanged,
    tr,
  ]);

  const {
    dialogSub,
    dialogIntent,
    dialogOpen,
    setDialogOpen,
    isSeatOpen,
    setSeatOpen,
    sections,
    activeUntil,
    busy,
    payPortalLoading,
    addCardLoading,
    cancelPortalLoading,
    continueLoading,
    addSeatLoading,
    reduceSeatLoading,
    loadingPlanKey,
    updatePlanKey,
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
    checkoutPlanKey,
  } = useBillingTab({
    subscription,
    canManage,
    billingEnabled,
    hasPaymentMethod,
    messages,
    onSubChanged,
  });

  const [comparePlanKey, setComparePlanKey] = useState<PlanKey | null>(null);

  const compareRecPlanKey =
    dialogSub == null
      ? "pro"
      : dialogIntent === "update"
        ? recommendedPlanForUpdate(dialogSub.planKey ?? "pro")
        : isNoPlan(dialogSub)
          ? "pro"
          : recommendedPlanForTrial(dialogSub.planKey ?? "pro");

  const onCompareSelectPlan = useCallback(
    (planKey: PlanKey) => {
      if (!dialogSub) return;

      if (dialogIntent === "update") {
        setComparePlanKey(planKey);
        setDialogOpen(true);
        return;
      }

      const selection = buildPlanSelection(
        planKey,
        dialogSub.interval === "year" ? "year" : "month",
        dialogSub.currency === "eur" ? "eur" : "usd",
        dialogSub,
        dialogIntent,
      );
      void onSelectPlan(selection);
    },
    [dialogIntent, dialogSub, onSelectPlan, setDialogOpen],
  );

  const onPlanDialogOpenChange = useCallback(
    (open: boolean) => {
      setDialogOpen(open);
      if (!open) setComparePlanKey(null);
    },
    [setDialogOpen],
  );

  if (error || subscriptionLoadFailed) {
    return (
      <BillingErrorState
        message={messages.loadError}
        retryLabel={messages.retry}
        onRetry={onRetry}
      />
    );
  }

  if (loading && subscription === null) {
    return <BillingLoadingState />;
  }

  const convertToYearlyLoading =
    updatePlanKey != null && updatePlanKey === subscription?.planKey;

  // Upcoming state derives from the stored schedule phases (phases[1]).
  const upcomingStart = subscription?.nextPhaseStart ?? null;
  const upcomingPlanKey = subscription?.nextPlanKey ?? null;
  const upcomingLabelPlanKey = upcomingPlanKey ?? subscription?.planKey ?? null;
  const upcomingPlanDiffers =
    upcomingPlanKey != null && upcomingPlanKey !== subscription?.planKey;
  const upcomingIntervalDiffers =
    subscription?.nextInterval != null &&
    subscription.nextInterval !== subscription.interval;
  const showPlanWording =
    upcomingLabelPlanKey != null &&
    (upcomingPlanDiffers || upcomingIntervalDiffers);
  const upcomingSeatsDiffers =
    subscription?.nextSeats != null &&
    subscription.nextSeats !== subscription.seats;
  const upcomingPrivateS3Removal = subscription?.nextHasPrivateS3 === false;
  const upcomingDate =
    upcomingStart != null
      ? formatDateLong(upcomingStart, normalizeLocale(i18n.locale), timeZone)
      : null;
  const upcomingNotice = showPlanWording
    ? upcomingPlanDiffers
      ? messages.upcomingPlanNotice(
          planNames[upcomingLabelPlanKey],
          upcomingDate ?? "",
        )
      : messages.upcomingIntervalNotice(upcomingDate ?? "")
    : upcomingSeatsDiffers
      ? messages.upcomingSeatsNotice(upcomingDate ?? "")
      : upcomingPrivateS3Removal
        ? messages.upcomingPrivateS3Notice(upcomingDate ?? "")
        : null;

  return (
    <div className="flex flex-col gap-4">
      {dialogSub ? (
        <div className="flex justify-end">
          <ComparePlanTrigger
            currentPlanKey={
              isNoPlan(dialogSub) ? undefined : (dialogSub.planKey ?? undefined)
            }
            recPlanKey={compareRecPlanKey}
            loadingPlanKey={loadingPlanKey}
            intent={dialogIntent}
            interval={dialogSub.interval}
            currency={dialogSub.currency}
            onSelectPlan={onCompareSelectPlan}
          />
        </div>
      ) : null}
      <>
        {!canManage ? (
          <p className="text-muted-foreground text-sm">
            {messages.contactAdminForBilling}
          </p>
        ) : null}
        {upcomingNotice ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-muted-foreground text-sm">{upcomingNotice}</p>
            {canManage && upcomingPlanDiffers ? (
              <Button
                variant="outline"
                size="sm"
                loading={releasingSchedule}
                disabled={busy || loading || releasingSchedule}
                onClick={() => void onReleaseSchedule("plan")}
                text={messages.cancelScheduledPlan}
              />
            ) : null}
            {canManage && upcomingIntervalDiffers ? (
              <Button
                variant="outline"
                size="sm"
                loading={releasingSchedule}
                disabled={busy || loading || releasingSchedule}
                onClick={() => void onReleaseSchedule("interval")}
                text={messages.cancelScheduledInterval}
              />
            ) : null}
            {canManage && upcomingSeatsDiffers ? (
              <Button
                variant="outline"
                size="sm"
                loading={releasingSchedule}
                disabled={busy || loading || releasingSchedule}
                onClick={() => void onReleaseSchedule("all")}
                text={messages.cancelScheduledChange}
              />
            ) : null}
          </div>
        ) : null}
        {canManage && grandfatheredFeatures ? (
          <p className="text-muted-foreground text-sm">
            {messages.grandfatheredNotice(
              grandfatheredFeatures.customDomainLinks,
              grandfatheredFeatures.indexFileLinks,
              grandfatheredFeatures.notificationLinks,
            )}
          </p>
        ) : null}
        {billingEnabled && canManage ? (
          <PaymentActionSection
            key={subscription?.status ?? "none"}
            onCompleted={onSubChanged}
          />
        ) : null}
        {subscription ? (
          <TrialBanner
            subscription={subscription}
            canManage={canManage}
            billingEnabled={billingEnabled}
            busy={busy}
            isLoading={loading}
            hasPaymentMethod={hasPaymentMethod}
            addCardLoading={addCardLoading}
            continueLoading={continueLoading}
            onAddCard={onAddCard}
            onContinuePlan={onContinuePlan}
          />
        ) : null}
        <BillingPrimarySection
          subscription={subscription}
          canManage={canManage}
          messages={messages}
          isLoading={loading}
          planActionDisabled={
            busy ||
            (subscription !== null &&
              showSummary(subscription) &&
              dialogSub === null)
          }
          payPortalLoading={payPortalLoading}
          payActionDisabled={actionDisabled(busy, payPortalLoading)}
          organizationId={organizationId}
          billingEnabled={billingEnabled}
          onOpenPortal={onPaymentPortal}
          onPlanAction={onPlanAction}
          checkoutLoading={checkoutPlanKey != null}
          hasPaymentMethod={hasPaymentMethod}
          onContinueSetup={() => {
            if (organizationId) {
              void startOnboarding(organizationId, i18n, {
                clearProgress: false,
              });
            }
          }}
          onConvertToYearly={onConvertToYearly}
          convertToYearlyLoading={convertToYearlyLoading}
        />
        {subscription ? (
          <AddonsSection
            subscription={subscription}
            canManage={sections.addSeat}
            disabled={busy || loading}
            onOpenAddSeats={onOpenAddSeats}
            onChanged={onSubChanged}
          />
        ) : null}
      </>
      {sections.payment ? (
        <PaymentSection
          canManage={canManage}
          loading={loading || payPortalLoading}
          disabled={actionDisabled(busy || loading, payPortalLoading)}
          onManage={onPaymentPortal}
        />
      ) : null}
      {canManage ? (
        <InvoicesSection
          invoices={invoices}
          invoiceYears={invoiceYears}
          invoicesHasMore={invoicesHasMore}
          onLoadMore={onLoadMoreInvoices}
          invoiceLoadFailed={invoiceLoadFailed}
          loading={loading}
          onRetry={onRetry}
        />
      ) : null}
      {billingEnabled && canManage ? (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            loading={syncing}
            disabled={busy || loading || syncing}
            onClick={() => void onSyncFromStripe()}
            text={messages.syncBilling}
          />
        </div>
      ) : null}
      {sections.cancel ? (
        <CancelSection
          canManage={canManage}
          loading={loading || cancelPortalLoading}
          disabled={actionDisabled(busy || loading, cancelPortalLoading)}
          activeUntil={activeUntil}
          isTrialing={subscription?.status === "trialing"}
          onOpenStripe={onCancelPortal}
        />
      ) : null}
      {sections.continue ? (
        <ContinueSection
          canManage={canManage}
          loading={loading || continueLoading}
          disabled={actionDisabled(busy || loading, continueLoading)}
          activeUntil={activeUntil}
          isTrialing={subscription?.status === "trialing"}
          onOpenStripe={onContinuePlan}
        />
      ) : null}
      {subscription && sections.addSeat ? (
        <AddSeatsDialog
          open={isSeatOpen}
          onOpenChange={setSeatOpen}
          subscription={subscription}
          loading={addSeatLoading || reduceSeatLoading}
          onConfirm={onConfirmAddSeats}
          onReduce={onReduceSeats}
        />
      ) : null}
      {dialogSub ? (
        <PlanChangeDialog
          subscription={dialogSub}
          intent={dialogIntent}
          open={dialogOpen}
          onOpenChange={onPlanDialogOpenChange}
          loadingPlanKey={loadingPlanKey}
          onSelectPlan={onSelectPlan}
          initialPlanKey={comparePlanKey}
        />
      ) : null}
    </div>
  );
}
