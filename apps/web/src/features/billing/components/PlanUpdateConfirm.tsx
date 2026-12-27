/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  extraUserPriceLabel,
  formatStripeAmount,
  getPlanByKey,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import { Info } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import {
  PlanPriceDisplay,
  usePlanMsgs,
} from "@/features/billing/components/plans";
import {
  usePlanUpdatePreview,
  type PreviewState,
} from "@/features/billing/hooks/usePlanUpdatePreview";
import { computeLostFeatures } from "@/features/billing/shared/plans/lostFeatures";
import {
  COMPARISON_FEATURE_MSGS,
  comparisonMsg,
} from "@/features/billing/shared/plans/planComparisonMsgs";
import type { PlanSelection } from "@/features/billing/shared/types";

interface PlanUpdateConfirmProps {
  open: boolean;
  selection: PlanSelection | null;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isTrialing?: boolean | undefined;
  currentPlanKey?: PlanKey | null | undefined;
}

function LostFeaturesNote({
  currentPlanKey,
  targetPlanKey,
  targetPlanName,
}: {
  currentPlanKey: PlanKey | null | undefined;
  targetPlanKey: PlanKey;
  targetPlanName: string;
}) {
  const { i18n } = useLingui();
  const msgs = usePlanMsgs();

  const lost = computeLostFeatures(currentPlanKey, targetPlanKey).map(
    (feature) => i18n._(comparisonMsg(COMPARISON_FEATURE_MSGS, feature.name)),
  );

  if (lost.length === 0) return null;
  const visible = lost.slice(0, 5);
  const label = [
    visible.join(", "),
    lost.length > visible.length
      ? msgs.andMoreFeatures(lost.length - visible.length)
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <p className="text-muted-foreground flex items-start gap-2 text-xs">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{msgs.lostFeaturesNote(targetPlanName, label)}</span>
    </p>
  );
}

function ExtrasSummary({
  selection,
  extraQty,
  included,
}: {
  selection: PlanSelection;
  extraQty: number;
  included: number;
}) {
  const msgs = usePlanMsgs();
  const { t } = useLingui();
  if (extraQty <= 0) return null;

  const extraRate = extraUserPriceLabel(
    selection.planKey,
    selection.currency,
    selection.interval,
  );
  const users = included + extraQty;

  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs font-medium">
        {msgs.previewExtrasLabel}
      </p>
      <p className="text-muted-foreground text-sm">
        {extraRate
          ? msgs.previewExtrasLine(extraQty, extraRate)
          : t`Extra seats are unavailable for this plan and billing period.`}
      </p>
      <p className="text-muted-foreground text-xs">
        {msgs.previewUsersLine(users, included, extraQty)}
      </p>
    </div>
  );
}

function ProrationPreview({
  selection,
  preview,
  isTrialing,
}: {
  selection: PlanSelection;
  preview: PreviewState;
  isTrialing: boolean;
}) {
  const { i18n } = useLingui();
  const msgs = usePlanMsgs();

  if (preview.status === "loading") {
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-xs">
        <Spinner className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{msgs.previewLoading}</span>
      </div>
    );
  }

  if (preview.status === "ready") {
    const {
      amountDue,
      currency,
      extraSeatQty: extraQty,
      includedSeats: included,
      deferred,
    } = preview.data;
    const hasExtras = extraQty > 0;

    if (isTrialing) {
      return (
        <div className="space-y-3">
          <ExtrasSummary
            selection={selection}
            extraQty={extraQty}
            included={included}
          />
          <p className="text-muted-foreground text-sm">
            {hasExtras
              ? msgs.previewTrialNoChargeExtras
              : msgs.previewTrialNoCharge}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <ExtrasSummary
          selection={selection}
          extraQty={extraQty}
          included={included}
        />
        {deferred ? (
          <p className="text-muted-foreground text-sm">
            {msgs.previewDeferred}
          </p>
        ) : amountDue > 0 ? (
          <p className="text-foreground text-sm font-medium">
            {hasExtras
              ? msgs.previewDueExtras(
                  formatStripeAmount(amountDue, currency, i18n.locale),
                )
              : msgs.previewDueToday(
                  formatStripeAmount(amountDue, currency, i18n.locale),
                )}
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            {hasExtras ? msgs.previewNoDueExtras : msgs.previewNoDueToday}
          </p>
        )}
      </div>
    );
  }

  if (preview.status === "error") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-muted-foreground text-xs">
          {msgs.previewUnavailable}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={preview.retry}
          text={msgs.previewRetry}
        />
      </div>
    );
  }

  return null;
}

export function PlanUpdateConfirm({
  open,
  selection,
  loading,
  onOpenChange,
  onConfirm,
  isTrialing = false,
  currentPlanKey,
}: PlanUpdateConfirmProps) {
  const msgs = usePlanMsgs();
  const preview = usePlanUpdatePreview(selection, open);

  if (!selection) return null;

  const plan = getPlanByKey(selection.planKey);
  const planName = msgs.planNames[selection.planKey];
  const intervalLabel =
    selection.interval === "year" ? msgs.yearly : msgs.monthly;
  const currencyLabel = selection.currency.toUpperCase();
  // Live Stripe trial state from the preview wins over a lagging DB `trialing` flag.
  const effectiveTrialing =
    preview.status === "ready" && preview.data.trialing !== undefined
      ? preview.data.trialing
      : isTrialing;

  return (
    <ConfirmAlertDialog
      open={open}
      onOpenChange={onOpenChange}
      title={msgs.confirmUpdateTitle}
      descriptionAsChild
      description={
        <div className="space-y-3">
          <p className="text-balance md:text-pretty">
            {effectiveTrialing
              ? msgs.trialUpdateDescription(
                  planName,
                  intervalLabel,
                  currencyLabel,
                )
              : preview.status === "error"
                ? msgs.confirmUpdateNeutralDescription(
                    planName,
                    intervalLabel,
                    currencyLabel,
                  )
                : preview.status === "ready" && preview.data.deferred
                  ? msgs.confirmUpdateDeferredDescription(
                      planName,
                      intervalLabel,
                      currencyLabel,
                    )
                  : msgs.confirmUpdateDescription(
                      planName,
                      intervalLabel,
                      currencyLabel,
                    )}
          </p>
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs font-medium">
              {msgs.newRateLabel}
            </p>
            <PlanPriceDisplay
              plan={plan}
              currency={selection.currency}
              interval={selection.interval}
              perMonthLabel={msgs.perMonth}
              perYearLabel={msgs.perYear}
              variant="inline"
            />
          </div>
          <LostFeaturesNote
            currentPlanKey={currentPlanKey}
            targetPlanKey={selection.planKey}
            targetPlanName={planName}
          />
          <ProrationPreview
            selection={selection}
            preview={preview}
            isTrialing={effectiveTrialing}
          />
        </div>
      }
      cancelLabel={<Trans>Back</Trans>}
      confirmLabel={msgs.confirmUpdateAction}
      confirmLoading={loading}
      confirmDisabled={preview.status === "loading"}
      onConfirm={onConfirm}
    />
  );
}
