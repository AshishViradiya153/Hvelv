"use client";

import { useLingui } from "@lingui/react/macro";

import {
  asPlanKey,
  extraUserPriceLabel,
  privateS3PriceLabel,
  type BillingCurrency,
  type BillingInterval,
  type PlanDisplay,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Check, Star } from "@hvelv/ui/components/icons";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import type { PlanHighlight } from "@/features/billing/shared/plans/planUi.ts";

import { PlanPriceDisplay } from "./PlanPriceDisplay";
import { usePlanMsgs } from "./usePlanMsgs";

export type PlanCardMode = "trial" | "subscribe" | "update";
export type PlanLayout = "default" | "onboarding";
export type TrialSelectKind = "no_card" | "with_card";

export type PlanCardNameTabs = {
  value: PlanKey;
  options: readonly { value: PlanKey; label: string }[];
  ariaLabel: string;
  onChange: (value: PlanKey) => void;
};

interface PlanCardProps {
  plan: PlanDisplay;
  currency: BillingCurrency;
  interval: BillingInterval;
  isLoading: boolean;
  loadingKind?: TrialSelectKind | null | undefined;
  disabled?: boolean | undefined;
  onSelectPlan: (planKey: PlanKey, kind?: TrialSelectKind) => void;
  isRecommended?: boolean | undefined;
  mode?: PlanCardMode | undefined;
  layout?: PlanLayout | undefined;
  isCurrentPlan?: boolean | undefined;
  highlight?: PlanHighlight | undefined;
  billingEnabled?: boolean | undefined;
  nameTabs?: PlanCardNameTabs | undefined;
}

function DualTrialCtas({
  plan,
  busy,
  loadingKind,
  onSelectPlan,
  isActionable,
  messages,
}: {
  plan: PlanDisplay;
  busy: boolean;
  loadingKind: TrialSelectKind | null;
  onSelectPlan: (planKey: PlanKey, kind?: TrialSelectKind) => void;
  isActionable: boolean;
  messages: ReturnType<typeof usePlanMsgs>;
}) {
  const noCardLoading = loadingKind === "no_card";
  const withCardLoading = loadingKind === "with_card";

  return (
    <div className="flex gap-1.5">
      <Button
        onClick={() => onSelectPlan(plan.key, "no_card")}
        disabled={busy && !noCardLoading}
        loading={noCardLoading}
        variant={isActionable && !busy ? "shine" : "default"}
        size="sm"
        className="min-w-0 flex-1 text-xs"
        text={
          noCardLoading
            ? messages.processing
            : messages.trialCta(plan.trialDays)
        }
      />
      <Button
        onClick={() => onSelectPlan(plan.key, "with_card")}
        disabled={busy && !withCardLoading}
        loading={withCardLoading}
        variant="outline"
        size="sm"
        className="min-w-0 flex-1 text-xs"
        text={
          withCardLoading
            ? messages.processing
            : messages.cardCta(plan.trialDaysWithCard)
        }
      />
    </div>
  );
}

export function PlanCard({
  plan,
  currency,
  interval,
  isLoading,
  loadingKind = null,
  disabled = false,
  onSelectPlan,
  isRecommended = false,
  mode = "trial",
  layout = "default",
  isCurrentPlan = false,
  highlight,
  billingEnabled = true,
  nameTabs,
}: PlanCardProps) {
  const messages = usePlanMsgs();
  const { i18n } = useLingui();
  const onboarding = layout === "onboarding";
  const features = messages.planPoints[plan.key];
  const extraUserPrice = extraUserPriceLabel(plan.key, currency, interval);
  const dualTrialCtas = mode === "trial" && onboarding && billingEnabled;

  const trialBadge =
    mode === "trial" ? (
      <span className="bg-primary/10 text-primary inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight">
        {dualTrialCtas
          ? messages.trialBadgeChoice(plan.trialDays, plan.trialDaysWithCard)
          : messages.trialBadge(plan.trialDays)}
      </span>
    ) : null;
  const priceDisplay = (
    <PlanPriceDisplay
      plan={plan}
      currency={currency}
      interval={interval}
      perMonthLabel={messages.perMonth}
      perYearLabel={messages.perYear}
      yearTotalSide={onboarding ? "right" : "below"}
    />
  );

  const isActionable = !(mode === "update" && isCurrentPlan);
  const isButtonDisabled = disabled || isLoading;

  return (
    <Card
      className={cn(
        "group relative flex h-full flex-col gap-2 overflow-visible border-2 py-0",
        "transition-all duration-300 ease-out",
        "hover:shadow-primary/5 hover:shadow-lg",
        isCurrentPlan && "ring-primary/30 ring-2",
        isRecommended
          ? "border-primary ring-primary/10 hover:ring-primary/20 shadow-md"
          : "border-border/80 hover:border-primary/40",
      )}
    >
      {isRecommended ? (
        <div className="pointer-events-none absolute inset-x-0 -top-3 z-10 flex justify-center">
          <span className="bg-primary text-primary-foreground inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap">
            <Star className="h-3 w-3 shrink-0 fill-current" />
            {messages.recommended}
          </span>
        </div>
      ) : null}

      <CardHeader className="flex flex-col gap-2 space-y-0 px-5 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2">
          {nameTabs ? (
            <SegmentedControl
              type="single"
              value={nameTabs.value}
              onValueChange={(value) => {
                const plan = asPlanKey(value);
                if (plan) nameTabs.onChange(plan);
              }}
              aria-label={nameTabs.ariaLabel}
            >
              {nameTabs.options.map((option) => (
                <SegmentedControlItem
                  key={option.value}
                  value={option.value}
                  className="px-1.5"
                >
                  {option.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          ) : (
            <CardTitle className="text-lg">
              {messages.planNames[plan.key]}
            </CardTitle>
          )}
          {onboarding && trialBadge ? (
            trialBadge
          ) : isCurrentPlan && (mode === "subscribe" || mode === "update") ? (
            <span className="bg-foreground text-background inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap">
              {mode === "update"
                ? messages.currentPlan
                : messages.currentTrialPlan}
            </span>
          ) : null}
        </div>

        <div className="w-full space-y-1">
          {onboarding ? (
            priceDisplay
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              {priceDisplay}
              {trialBadge}
            </div>
          )}
        </div>

        <p className="text-muted-foreground text-xs">
          {messages.planTaglines[plan.key]}
        </p>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-2 px-5 pt-0 pb-4">
        {messages.prevPlanIntro[plan.key] ? (
          <p className="text-muted-foreground text-xs font-medium">
            {messages.prevPlanIntro[plan.key]}
          </p>
        ) : null}
        <TooltipProvider delayDuration={200}>
          <ul className="space-y-1.5">
            {features.map((feature, index) => {
              const isHit =
                isRecommended &&
                !isCurrentPlan &&
                highlight != null &&
                feature.limits?.includes(highlight) === true;

              return (
                <li
                  key={`${plan.key}-feature-${index}`}
                  className={cn(
                    "text-foreground flex items-start gap-2 rounded-md text-xs transition-colors",
                    isHit &&
                      "bg-primary/10 text-primary ring-primary/25 -mx-1.5 px-1.5 py-1 font-medium ring-1",
                  )}
                >
                  <Check className="text-primary mt-0.5 h-4 w-4 shrink-0" />{" "}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline-offset-3 hover:underline hover:decoration-dotted">
                        {i18n._(feature.label)}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={2} className="text-center">
                      <p>{i18n._(feature.tooltip)}</p>
                    </TooltipContent>
                  </Tooltip>
                </li>
              );
            })}
          </ul>

          <div className="pt-2">
            <p className="text-muted-foreground text-xs font-medium">
              {messages.addonsTitle}
            </p>
            <ul className="mt-1 space-y-1.5">
              <li className="text-foreground flex items-start gap-2 text-xs">
                <Check className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline-offset-3 hover:underline hover:decoration-dotted">
                        {messages.extraUsersLabel}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={2} className="text-center">
                      <p>{messages.extraUsersTooltip}</p>
                    </TooltipContent>
                  </Tooltip>
                  {extraUserPrice ? (
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {messages.extraUserRate(extraUserPrice)}
                    </span>
                  ) : null}
                </div>
              </li>
              <li className="text-foreground flex items-start gap-2 text-xs">
                <Check className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline-offset-3 hover:underline hover:decoration-dotted">
                        {messages.privateS3Label}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent sideOffset={2} className="text-center">
                      <p>{messages.privateS3Tooltip}</p>
                    </TooltipContent>
                  </Tooltip>
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {messages.privateS3Rate(
                      privateS3PriceLabel(currency, interval),
                      interval,
                    )}
                  </span>
                </div>
              </li>
            </ul>
          </div>
        </TooltipProvider>

        <div className="mt-auto pt-1">
          {dualTrialCtas ? (
            <DualTrialCtas
              plan={plan}
              busy={disabled || isLoading}
              loadingKind={isLoading ? loadingKind : null}
              onSelectPlan={onSelectPlan}
              isActionable={isActionable}
              messages={messages}
            />
          ) : (
            <Button
              onClick={() => onSelectPlan(plan.key)}
              disabled={isButtonDisabled}
              loading={isLoading}
              variant={
                isActionable && !isButtonDisabled
                  ? "shine"
                  : isActionable
                    ? "default"
                    : "outline"
              }
              className="w-full"
              text={
                isLoading
                  ? messages.processing
                  : mode === "update"
                    ? isCurrentPlan
                      ? messages.currentPlan
                      : messages.updatePlan
                    : mode === "subscribe"
                      ? isCurrentPlan
                        ? messages.getPlan(messages.planNames[plan.key])
                        : messages.choosePlan
                      : messages.startFreeTrial
              }
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
