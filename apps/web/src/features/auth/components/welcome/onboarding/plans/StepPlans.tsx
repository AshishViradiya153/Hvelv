/* @license Enterprise */

"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";
import {
  detectBillingCurrency,
  getTrialDays,
  onboardingPlans,
  pathForPlan,
  recommendedPlanForPath,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import { useActiveOrganizationId } from "@/features/auth/hooks/useSessionContext";
import {
  CardDialog,
  COMPACT_PICKER,
  gridCols,
  pickerKey,
  PLAN_TEXT_LINK_STYLES,
  PlanListToggle,
  planPickerCount,
  PlansPicker,
  usePlanMsgs,
  type CardPick,
  type TrialSelectKind,
} from "@/features/billing";
import { useActiveOrganization } from "@/features/organization";
import { getTrial, startTrial } from "@/lib/actions/billing";
import { idempotencyKey } from "@/lib/idempotency/validateKey";
import { invalidateKey } from "@/lib/query/invalidation";

import { useMessages } from "../hooks/useMessages";
import { recoverTrial, trialHintFor, type TrialHint } from "./recoverTrial";
import { useCardReturn } from "./useCardReturn";

const TRIAL_TOAST_MS = 10_000;

interface StepPlansProps {
  productPath: "document" | "dataroom";
  showAllPlans: boolean;
  onShowAllPlansChange: (showAll: boolean) => void;
  onComplete: (result: {
    planKey: PlanKey;
    productPath: "document" | "dataroom";
  }) => void;
  onBack: () => void;
  billingEnabled?: boolean | undefined;
  /** A trial already read on the server, so the client can resume without a probe. */
  initialTrial?: TrialHint | undefined;
}

type PlansUi = {
  interval: CardPick["interval"];
  currency: CardPick["currency"];
  loadingPlanKey: PlanKey | null;
  loadingKind: TrialSelectKind | null;
  card: CardPick | null;
};

type PlansAction =
  | { type: "setInterval"; interval: CardPick["interval"] }
  | { type: "setCurrency"; currency: CardPick["currency"] }
  | {
      type: "setLoading";
      planKey: PlanKey | null;
      kind: TrialSelectKind | null;
    }
  | { type: "openCard"; pick: CardPick }
  | { type: "closeCard" };

function plansReducer(state: PlansUi, action: PlansAction): PlansUi {
  switch (action.type) {
    case "setInterval":
      return { ...state, interval: action.interval };
    case "setCurrency":
      return { ...state, currency: action.currency };
    case "setLoading":
      return {
        ...state,
        loadingPlanKey: action.planKey,
        loadingKind: action.kind,
      };
    case "openCard":
      return {
        ...state,
        loadingPlanKey: null,
        loadingKind: null,
        card: action.pick,
      };
    case "closeCard":
      return { ...state, card: null };
  }
}

export function StepPlans({
  productPath,
  showAllPlans,
  onShowAllPlansChange,
  onComplete,
  onBack,
  billingEnabled: billingEnabledProp,
  initialTrial,
}: StepPlansProps) {
  const messages = useMessages();
  const planMessages = usePlanMsgs();
  const { activeOrganization, isPending: orgIsPending } =
    useActiveOrganization();
  const { data: sessionOrganizationId, isLoading: sessionOrgLoading } =
    useActiveOrganizationId();
  // The session's active org is set by activateOrg() before navigation and is
  // authoritative on a fresh account; the org directory query can still be
  // resolving or stale at this point.
  const organizationId = sessionOrganizationId ?? activeOrganization?.id;

  const [ui, dispatch] = useReducer(plansReducer, {
    interval: "year",
    currency: detectBillingCurrency(),
    loadingPlanKey: null,
    loadingKind: null,
    card: null,
  });

  const recoveredOrg = useRef<string | null>(null);
  const completed = useRef(false);

  const plans = onboardingPlans(productPath, showAllPlans);
  const pickerRemountKey = pickerKey(plans, ui.interval, ui.currency);
  const billingEnabled =
    billingEnabledProp ??
    Boolean(process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]);

  const completeTrial = useCallback(
    async (
      planKey: PlanKey,
      resolvedProductPath: "document" | "dataroom",
      options?: { toast?: boolean | undefined; trialDays?: number | undefined },
    ) => {
      await Promise.all([
        invalidateKey(ORGS_QUERY_KEY),
        invalidateKey("/api/billing"),
      ]);

      if (options?.toast !== false) {
        const planName = planMessages.planNames[planKey];
        const trialDays = options?.trialDays ?? getTrialDays(false);
        toast.success(planMessages.trialSuccessToast(planName, trialDays), {
          duration: TRIAL_TOAST_MS,
        });
      }
      onComplete({ planKey, productPath: resolvedProductPath });
    },
    [onComplete, planMessages],
  );

  const completeOnce = useCallback(
    async (
      planKey: PlanKey,
      resolvedProductPath: "document" | "dataroom",
      options?: { toast?: boolean | undefined; trialDays?: number | undefined },
    ) => {
      if (completed.current) return;
      completed.current = true;
      try {
        await completeTrial(planKey, resolvedProductPath, options);
      } catch (error) {
        // Release the guard so a failed completion can be retried.
        completed.current = false;
        throw error;
      }
    },
    [completeTrial],
  );

  const { fromReturn } = useCardReturn({
    organizationId,
    onSuccess: async (result) => {
      await completeOnce(result.planKey, result.productPath, {
        // Trial-limit-reached checkouts are paid, not trials: no trial toast.
        toast: result.trial,
        trialDays: result.trialDays,
      });
      recoveredOrg.current = organizationId ?? null;
    },
  });

  useEffect(() => {
    if (
      !organizationId ||
      recoveredOrg.current === organizationId ||
      fromReturn
    ) {
      return;
    }

    const state: { cancelled: boolean } = { cancelled: false };
    const wasCancelled = () => state.cancelled || completed.current;

    // The server hint only carries a found trial; a miss is probed below.
    const hint = trialHintFor(initialTrial, organizationId);

    const resume = async () => {
      const trial =
        hint ??
        (await recoverTrial({
          probe: () => getTrial({ organizationId }),
          isCancelled: wasCancelled,
        }));
      if (!trial || wasCancelled()) return;
      recoveredOrg.current = organizationId;
      await completeOnce(trial.planKey, pathForPlan(trial.planKey), {
        toast: false,
      });
    };

    void resume().catch(() => undefined);

    return () => {
      state.cancelled = true;
    };
  }, [initialTrial, organizationId, completeOnce, fromReturn]);

  const handleStartTrial = useCallback(
    async (planKey: PlanKey, kind: TrialSelectKind = "no_card") => {
      const orgResolving =
        !organizationId && (orgIsPending || sessionOrgLoading);
      if (fromReturn || orgResolving) return;
      if (!organizationId) {
        toast.error(messages.organizationNotFound);
        return;
      }

      const resolvedProductPath = showAllPlans
        ? pathForPlan(planKey)
        : productPath;

      if (kind === "with_card") {
        const pick: CardPick = {
          planKey,
          productPath: resolvedProductPath,
          interval: ui.interval,
          currency: ui.currency,
        };
        dispatch({ type: "openCard", pick });
        return;
      }

      dispatch({ type: "setLoading", planKey, kind });
      try {
        const result = await startTrial({
          organizationId: asOrganizationId(organizationId),
          planKey,
          productPath: resolvedProductPath,
          interval: ui.interval,
          currency: ui.currency,
          // Stable per org + plan + selection: duplicate clicks/tabs reuse the
          // same Stripe trial instead of minting a fresh key each click.
          idempotencyKey: idempotencyKey(
            "trial-start",
            organizationId,
            planKey,
            resolvedProductPath,
            ui.interval,
            ui.currency,
          ),
        });

        if (!result.success) {
          toast.error(result.error);
          return;
        }

        await completeOnce(planKey, resolvedProductPath, {
          trialDays: getTrialDays(false),
        });
        recoveredOrg.current = organizationId;
      } catch {
        toast.error(planMessages.trialError);
      } finally {
        dispatch({ type: "setLoading", planKey: null, kind: null });
      }
    },
    [
      organizationId,
      orgIsPending,
      sessionOrgLoading,
      completeOnce,
      messages.organizationNotFound,
      planMessages.trialError,
      productPath,
      showAllPlans,
      ui.currency,
      ui.interval,
      fromReturn,
    ],
  );

  return (
    <div>
      <div
        className={cn(
          showAllPlans &&
            "relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2",
        )}
      >
        <div
          className={cn(
            showAllPlans && "mx-auto w-full max-w-360 px-3 sm:px-5 lg:px-8",
            !showAllPlans &&
              productPath === "dataroom" &&
              "mx-auto w-full max-w-6xl",
          )}
        >
          <PlansPicker
            key={pickerRemountKey}
            plans={plans}
            productPath={productPath}
            title={
              <h1 className="text-foreground text-lg font-semibold text-balance sm:text-xl md:text-2xl">
                {planMessages.title}
              </h1>
            }
            columns={gridCols(planPickerCount(plans))}
            mode="trial"
            interval={ui.interval}
            onIntervalChange={(interval) =>
              dispatch({ type: "setInterval", interval })
            }
            currency={ui.currency}
            onCurrencyChange={(currency) =>
              dispatch({ type: "setCurrency", currency })
            }
            loadingPlanKey={ui.loadingPlanKey}
            loadingKind={ui.loadingKind}
            disabled={
              fromReturn ||
              (!organizationId && (orgIsPending || sessionOrgLoading))
            }
            onSelectPlan={handleStartTrial}
            layout="onboarding"
            recPlanKey={recommendedPlanForPath(productPath)}
            billingEnabled={billingEnabled}
            {...COMPACT_PICKER}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className={PLAN_TEXT_LINK_STYLES}
        >
          {messages.back}
        </button>
        <span className="text-muted-foreground text-xs" aria-hidden="true">
          ·
        </span>
        <PlanListToggle
          showAllPlans={showAllPlans}
          onToggle={() => onShowAllPlansChange(!showAllPlans)}
        />
      </div>

      {organizationId && ui.card ? (
        <CardDialog
          open
          onOpenChange={(open) => {
            if (!open) dispatch({ type: "closeCard" });
          }}
          organizationId={organizationId}
          planKey={ui.card.planKey}
          productPath={ui.card.productPath}
          interval={ui.card.interval}
          currency={ui.card.currency}
          onSuccess={async (result) => {
            await completeOnce(result.planKey, result.productPath, {
              toast: result.trial,
              trialDays: result.trialDays,
            });
            recoveredOrg.current = organizationId;
            dispatch({ type: "closeCard" });
          }}
          onAlreadySubscribed={async () => {
            // 409 already-subscribed: finish onboarding silently, no error toast.
            const card = ui.card;
            if (!card) return;
            await completeOnce(card.planKey, card.productPath, {
              toast: false,
            });
            recoveredOrg.current = organizationId;
            dispatch({ type: "closeCard" });
          }}
        />
      ) : null}
    </div>
  );
}
