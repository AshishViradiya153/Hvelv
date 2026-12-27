"use client";

import { useState, type SubmitEvent } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  extraUserPriceAmount,
  formatPlanPrice,
  MAX_EXTRA_SEATS,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Minus, Plus } from "@hvelv/ui/components/icons";

import { useAddSeats } from "@/features/billing/hooks/useAddSeats";
import { minExtraSeats } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { SubView } from "@/features/billing/shared/types";

import { useBillingMsgs } from "./useBillingMsgs";

interface AddSeatsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: SubView;
  loading: boolean;
  onConfirm: (extraQty: number) => void | Promise<boolean>;
  /** Target extra-seat quantity to reduce to, not the number of seats to remove. */
  onReduce?: (extraQty: number) => void | Promise<boolean>;
}

const QUICK_ADD_STEPS = [1, 5, 10] as const;
const QUICK_REDUCE_STEPS = [5, 10, 50] as const;

interface SeatStepperProps {
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  label: string;
  onChange: (value: number) => void;
}

function SeatStepper({
  value,
  min,
  max,
  disabled,
  label,
  onChange,
}: SeatStepperProps) {
  const { t } = useLingui();
  return (
    <div className="border-border bg-muted/30 flex flex-col items-center gap-3 rounded-lg border px-4 py-5">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 rounded-full"
          icon={<Minus className="size-4" />}
          disabled={disabled || value <= min}
          aria-label={t`Decrease extra seats`}
          onClick={() => onChange(value - 1)}
        />
        <div className="flex min-w-24 flex-col items-center px-2">
          <span className="text-foreground text-4xl font-semibold tabular-nums">
            {value}
          </span>
          <span className="text-muted-foreground text-xs font-medium">
            {label}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 rounded-full"
          icon={<Plus className="size-4" />}
          disabled={disabled || value >= max}
          aria-label={t`Increase extra seats`}
          onClick={() => onChange(value + 1)}
        />
      </div>
    </div>
  );
}

export function AddSeatsDialog({
  open,
  onOpenChange,
  subscription,
  loading,
  onConfirm,
  onReduce,
}: AddSeatsDialogProps) {
  const { i18n } = useLingui();
  const messages = useBillingMsgs();
  const { qty, setQty, min, max, extra, addQty, nextUsers, handleOpenChange } =
    useAddSeats(subscription, loading, onOpenChange);
  const onTrial = subscription.status === "trialing";
  const [reducing, setReducing] = useState(false);
  const [reduceTarget, setReduceTarget] = useState(0);

  const maxReduction = Math.max(0, extra - 1);
  const members = subscription.members ?? 0;
  const hasUsage = subscription.members != null;
  const usageMinExtra = hasUsage ? minExtraSeats(subscription) : 0;
  const canReduce = extra > 0 && usageMinExtra < extra;
  const unitPrice = subscription.planKey
    ? extraUserPriceAmount(
        subscription.planKey,
        subscription.currency,
        subscription.interval === "year" ? "year" : "month",
      )
    : null;
  const reducedPriceLabel =
    unitPrice != null
      ? formatPlanPrice(
          unitPrice * reduceTarget,
          subscription.currency,
          i18n.locale,
        )
      : null;
  const quickSteps = QUICK_ADD_STEPS.filter((step) => qty + step <= max);

  const changeOpen = (nextOpen: boolean) => {
    if (!nextOpen) {
      setReducing(false);
      setReduceTarget(0);
    }
    handleOpenChange(nextOpen);
  };

  const startReducing = () => {
    setReduceTarget(maxReduction);
    setReducing(true);
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    if (reducing) {
      if (!onReduce || reduceTarget >= extra || reduceTarget < usageMinExtra)
        return;
      void onReduce(reduceTarget);
      return;
    }
    if (addQty < 1 || extra + addQty > MAX_EXTRA_SEATS) return;
    void onConfirm(qty);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent size="medium">
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {reducing
                ? messages.reduceSeatsDialogTitle
                : messages.addSeatsDialogTitle}
            </DialogTitle>
            <DialogDescription
              className={
                reducing || onTrial
                  ? "text-muted-foreground text-center text-xs"
                  : "sr-only"
              }
            >
              {reducing
                ? onTrial
                  ? messages.reduceSeatsDescriptionTrial
                  : messages.reduceSeatsDescription
                : onTrial
                  ? messages.trialSeatsDescription
                  : messages.addSeatsDialogDescription}
            </DialogDescription>
          </DialogHeader>

          <DialogSection className="space-y-4">
            <SeatStepper
              value={reducing ? reduceTarget : qty}
              min={reducing ? usageMinExtra : min}
              max={reducing ? maxReduction : max}
              disabled={loading}
              label={
                reducing ? messages.reduceSeatStepLabel : messages.seatStepLabel
              }
              onChange={reducing ? setReduceTarget : setQty}
            />
            <p className="text-muted-foreground text-center text-xs">
              {messages.seatIncludedHint(subscription.included)}
            </p>

            {reducing ? (
              <>
                {hasUsage ? (
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-center text-xs">
                      {messages.reduceUsageSummary(members, usageMinExtra)}
                    </p>
                    {reducedPriceLabel ? (
                      <p className="text-muted-foreground text-center text-xs">
                        {messages.reducePriceSummary(
                          reduceTarget,
                          reducedPriceLabel,
                        )}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-muted-foreground border-border bg-muted/30 rounded-md border px-3 py-2.5 text-sm">
                  {onTrial
                    ? messages.reduceSeatsEffectiveTrial
                    : messages.reduceSeatsEffective}
                </p>
                <div className="space-y-2">
                  <p className="text-muted-foreground text-xs font-medium">
                    {messages.quickReduceLabel}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_REDUCE_STEPS.filter(
                      (step) => reduceTarget - step >= usageMinExtra,
                    ).map((step) => (
                      <Button
                        key={step}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        text={messages.quickReduceSeats(step)}
                        onClick={() => setReduceTarget(reduceTarget - step)}
                      />
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loading || reduceTarget === usageMinExtra}
                      onClick={() => setReduceTarget(usageMinExtra)}
                      text={messages.reduceAllSeats}
                    />
                  </div>
                </div>
              </>
            ) : quickSteps.length > 0 ? (
              <div className="space-y-2">
                <p className="text-muted-foreground text-xs font-medium">
                  {messages.quickAddLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickSteps.map((step) => (
                    <Button
                      key={step}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loading}
                      text={messages.quickAddSeats(step)}
                      onClick={() => setQty(qty + step)}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {!reducing && addQty > 0 ? (
              <p className="text-muted-foreground border-border bg-muted/30 rounded-md border px-3 py-2.5 text-sm">
                {messages.seatAddSummary(nextUsers, qty, addQty)}
              </p>
            ) : null}
          </DialogSection>

          <DialogFooter>
            {!reducing && onReduce && canReduce ? (
              <Button
                type="button"
                variant="ghost"
                disabled={loading}
                onClick={startReducing}
                text={messages.reduceSeatsButton}
              />
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() =>
                reducing ? setReducing(false) : changeOpen(false)
              }
              text={messages.addSeatsCancel}
            />
            <Button
              type="submit"
              disabled={
                loading ||
                (reducing
                  ? reduceTarget >= extra || reduceTarget < usageMinExtra
                  : addQty < 1)
              }
              loading={loading}
              text={
                loading
                  ? messages.addingSeats
                  : reducing
                    ? messages.reduceSeatsConfirm(extra - reduceTarget)
                    : messages.addSeatsConfirm
              }
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
