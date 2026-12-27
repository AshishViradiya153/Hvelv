"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  FEATURE_DATA,
  PLAN_ORDER,
  type ComparisonFeatureKey,
} from "@hvelv/stripe/catalog";
import { ChevronDown, Info } from "@hvelv/ui/components/icons";

import {
  COMPARISON_FEATURE_MSGS,
  comparisonMsg,
} from "@/features/billing/shared/plans/planComparisonMsgs";

import { usePlanMsgs } from "../usePlanMsgs";

function featureFor(key: ComparisonFeatureKey | undefined) {
  if (!key) return undefined;
  return FEATURE_DATA.flatMap((category) => category.features).find(
    (feature) => feature.key === key,
  );
}

/** Calls out the feature that triggered the upgrade gate and links to its row. */
export function HighlightBanner({
  highlightKeys,
  onJump,
}: {
  highlightKeys?: readonly ComparisonFeatureKey[] | undefined;
  onJump: () => void;
}) {
  const { i18n } = useLingui();
  const messages = usePlanMsgs();
  const feature = featureFor(highlightKeys?.[0]);
  if (!feature) return null;

  const minPlan = PLAN_ORDER.find(
    (plan) =>
      feature.values[plan] !== 0 &&
      feature.values[plan] !== "No" &&
      feature.values[plan] !== "ENTERPRISE",
  );
  const featureName = i18n._(
    comparisonMsg(COMPARISON_FEATURE_MSGS, feature.name),
  );
  const planName = minPlan ? messages.planNames[minPlan] : null;

  return (
    <div className="bg-primary/5 border-primary/20 text-foreground mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm">
      <div className="flex min-w-0 items-center gap-2">
        <Info className="text-primary h-4 w-4 shrink-0" aria-hidden />
        {minPlan ? (
          <span>
            <Trans>
              <strong>{featureName}</strong> is available on{" "}
              <strong>{planName}</strong> and higher.
            </Trans>
          </span>
        ) : (
          <span>
            <Trans>
              <strong>{featureName}</strong> is available on our plans.
            </Trans>
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onJump}
        className="text-primary hover:text-primary/80 inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium underline-offset-4 hover:underline"
      >
        <Trans>Jump to row</Trans>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
