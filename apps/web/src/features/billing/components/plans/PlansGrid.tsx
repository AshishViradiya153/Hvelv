"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  type BillingCurrency,
  type BillingInterval,
  type PlanDisplay,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import { ChevronLeft, ChevronRight } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import {
  gridCols,
  isRecommendedPlan,
  shouldPairPlanFamilies,
  type PlanCols,
  type PlanHighlight,
} from "@/features/billing/shared/plans/planUi.ts";

import {
  PlanCard,
  type PlanCardMode,
  type PlanCardNameTabs,
  type PlanLayout,
  type TrialSelectKind,
} from "./PlanCard";
import { usePlanMsgs } from "./usePlanMsgs";

type DocumentTierKey = Extract<PlanKey, "personal" | "pro">;
type BusinessTierKey = Extract<PlanKey, "businessPlus" | "advanced">;
type FamilyFocus = "document" | "dataroom";

type PlanSlot =
  | { kind: "plan"; plan: PlanDisplay }
  | {
      kind: "documentPair";
      personal: PlanDisplay;
      pro: PlanDisplay;
    }
  | {
      kind: "businessPair";
      businessPlus: PlanDisplay;
      advanced: PlanDisplay;
    };

function buildPlanSlots(plans: PlanDisplay[], focus: FamilyFocus): PlanSlot[] {
  if (!shouldPairPlanFamilies(plans)) {
    return plans.map((plan) => ({ kind: "plan" as const, plan }));
  }

  const byKey = new Map(plans.map((plan) => [plan.key, plan]));
  const requiredPlan = (key: PlanDisplay["key"]): PlanDisplay => {
    const plan = byKey.get(key);
    if (!plan) {
      // shouldPairPlanFamilies guarantees the full paired catalog is present.
      throw new Error(`Missing plan in paired catalog: ${key}`);
    }
    return plan;
  };
  const personal = requiredPlan("personal");
  const pro = requiredPlan("pro");
  const businessPlus = requiredPlan("businessPlus");
  const advanced = requiredPlan("advanced");

  const docPair =
    focus === "document"
      ? ({ kind: "documentPair", personal, pro } as const)
      : null;
  const roomPair =
    focus === "dataroom"
      ? ({ kind: "businessPair", businessPlus, advanced } as const)
      : null;

  const slots: PlanSlot[] = [];
  let docsPaired = false;
  let roomsPaired = false;

  for (const plan of plans) {
    if (docPair != null && (plan.key === "personal" || plan.key === "pro")) {
      if (!docsPaired) {
        slots.push(docPair);
        docsPaired = true;
      }
      continue;
    }
    if (
      roomPair != null &&
      (plan.key === "businessPlus" || plan.key === "advanced")
    ) {
      if (!roomsPaired) {
        slots.push(roomPair);
        roomsPaired = true;
      }
      continue;
    }
    slots.push({ kind: "plan", plan });
  }

  return slots;
}

function slotKey(slot: PlanSlot): string {
  if (slot.kind === "plan") return slot.plan.key;
  if (slot.kind === "documentPair") return "document-pair";
  return "business-pair";
}

function defaultFamilyFocus(
  productPath: "document" | "dataroom",
  recPlanKey: PlanKey | undefined,
  currentPlanKey: PlanKey | undefined,
): FamilyFocus {
  const hint = currentPlanKey ?? recPlanKey;
  if (hint === "personal" || hint === "pro") return "document";
  if (hint === "business" || hint === "businessPlus" || hint === "advanced") {
    return "dataroom";
  }
  return productPath === "document" ? "document" : "dataroom";
}

function pickTierKey<T extends PlanKey>(
  allowed: readonly T[],
  fallback: T,
  recPlanKey: PlanKey | undefined,
  currentPlanKey: PlanKey | undefined,
): T {
  if (
    currentPlanKey != null &&
    (allowed as readonly PlanKey[]).includes(currentPlanKey)
  ) {
    return currentPlanKey as T;
  }
  if (
    recPlanKey != null &&
    (allowed as readonly PlanKey[]).includes(recPlanKey)
  ) {
    return recPlanKey as T;
  }
  return fallback;
}

const DOCUMENT_TIERS = [
  "personal",
  "pro",
] as const satisfies readonly DocumentTierKey[];
const BUSINESS_TIERS = [
  "businessPlus",
  "advanced",
] as const satisfies readonly BusinessTierKey[];

function plansListKey(plans: readonly PlanDisplay[]): string {
  return plans.map((plan) => plan.key).join("-");
}

interface PlansGridProps {
  plans: PlanDisplay[];
  productPath: "document" | "dataroom";
  currency: BillingCurrency;
  interval: BillingInterval;
  loadingPlanKey: PlanKey | null;
  loadingKind?: TrialSelectKind | null | undefined;
  disabled?: boolean | undefined;
  onSelectPlan: (planKey: PlanKey, kind?: TrialSelectKind) => void;
  columns?: PlanCols | undefined;
  mode?: PlanCardMode | undefined;
  currentPlanKey?: PlanKey | undefined;
  currentInterval?: BillingInterval | undefined;
  showRec?: boolean | undefined;
  density?: "default" | "compact" | undefined;
  layout?: PlanLayout | undefined;
  recPlanKey?: PlanKey | undefined;
  highlight?: PlanHighlight | undefined;
  billingEnabled?: boolean | undefined;
}

export function PlansGrid({
  plans,
  productPath,
  currency,
  interval,
  loadingPlanKey,
  loadingKind = null,
  disabled = false,
  onSelectPlan,
  columns: columnsProp = 2,
  mode = "trial",
  currentPlanKey,
  currentInterval,
  showRec = true,
  density = "default",
  layout = "default",
  recPlanKey,
  highlight,
  billingEnabled = true,
}: PlansGridProps) {
  const { t } = useLingui();
  const messages = usePlanMsgs();
  const listKey = plansListKey(plans);
  const syncKey = [
    listKey,
    productPath,
    recPlanKey ?? "",
    currentPlanKey ?? "",
  ].join("|");

  const [pickerSyncKey, setPickerSyncKey] = useState(syncKey);
  const [familyFocus, setFamilyFocus] = useState<FamilyFocus>(() =>
    defaultFamilyFocus(productPath, recPlanKey, currentPlanKey),
  );
  const [documentTier, setDocumentTier] = useState<DocumentTierKey>(() =>
    pickTierKey(DOCUMENT_TIERS, "pro", recPlanKey, currentPlanKey),
  );
  const [businessTier, setBusinessTier] = useState<BusinessTierKey>(() =>
    pickTierKey(BUSINESS_TIERS, "businessPlus", recPlanKey, currentPlanKey),
  );
  const [activeSlide, setActiveSlide] = useState(0);

  if (pickerSyncKey !== syncKey) {
    setPickerSyncKey(syncKey);
    setActiveSlide(0);
    setFamilyFocus(defaultFamilyFocus(productPath, recPlanKey, currentPlanKey));
    setDocumentTier(
      pickTierKey(DOCUMENT_TIERS, "pro", recPlanKey, currentPlanKey),
    );
    setBusinessTier(
      pickTierKey(BUSINESS_TIERS, "businessPlus", recPlanKey, currentPlanKey),
    );
  }

  const slots = buildPlanSlots(plans, familyFocus);
  const columns =
    slots.length !== plans.length ? gridCols(slots.length) : columnsProp;
  const lastSlideIndex = Math.max(0, slots.length - 1);
  const clampedActiveSlide = Math.min(activeSlide, lastSlideIndex);
  if (clampedActiveSlide !== activeSlide) {
    setActiveSlide(clampedActiveSlide);
  }

  const is4Col = columns === 4;
  const is3Col = columns === 3;
  const single = slots.length === 1;
  const recCtx = { showRec, productPath, recPlanKey };
  const gridGap = density === "compact" ? "gap-3" : "gap-5";
  const recPad = showRec && (density === "compact" ? "pt-5" : "pt-6");

  const documentNameTabs: PlanCardNameTabs = {
    value: documentTier,
    options: [
      { value: "personal", label: messages.planNames.personal },
      { value: "pro", label: messages.planNames.pro },
    ],
    ariaLabel: messages.documentTiersToggleLabel,
    onChange: (value) => {
      if (value !== "personal" && value !== "pro") return;
      setDocumentTier(value);
      if (familyFocus !== "document") {
        setFamilyFocus("document");
        setActiveSlide(0);
      }
    },
  };

  const businessNameTabs: PlanCardNameTabs = {
    value: businessTier,
    options: [
      { value: "businessPlus", label: messages.planNames.businessPlus },
      { value: "advanced", label: messages.planNames.advanced },
    ],
    ariaLabel: messages.businessTiersToggleLabel,
    onChange: (value) => {
      if (value !== "businessPlus" && value !== "advanced") return;
      setBusinessTier(value);
      if (familyFocus !== "dataroom") {
        setFamilyFocus("dataroom");
        setActiveSlide(0);
      }
    },
  };

  const renderCard = (plan: PlanDisplay, nameTabs?: PlanCardNameTabs) => {
    const isCurrent =
      mode === "update"
        ? currentPlanKey === plan.key && currentInterval === interval
        : currentPlanKey === plan.key;

    return (
      <PlanCard
        plan={plan}
        currency={currency}
        interval={interval}
        isLoading={loadingPlanKey === plan.key}
        loadingKind={loadingPlanKey === plan.key ? loadingKind : null}
        disabled={
          disabled || loadingPlanKey != null || (mode === "update" && isCurrent)
        }
        onSelectPlan={onSelectPlan}
        isRecommended={isRecommendedPlan(plan.key, recCtx)}
        mode={mode}
        layout={layout}
        isCurrentPlan={isCurrent}
        highlight={highlight}
        billingEnabled={billingEnabled}
        nameTabs={nameTabs}
      />
    );
  };

  const renderSlot = (slot: PlanSlot) => {
    if (slot.kind === "plan") {
      return renderCard(slot.plan);
    }
    if (slot.kind === "documentPair") {
      const activePlan = documentTier === "pro" ? slot.pro : slot.personal;
      return renderCard(activePlan, documentNameTabs);
    }
    const activePlan =
      businessTier === "advanced" ? slot.advanced : slot.businessPlus;
    return renderCard(activePlan, businessNameTabs);
  };

  return (
    <>
      <div
        className={cn(
          "hidden md:grid",
          gridGap,
          recPad,
          single && "mx-auto w-full max-w-md grid-cols-1",
          !single && is4Col && "grid-cols-2 md:grid-cols-4",
          !single && is3Col && "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
          !single && !is4Col && !is3Col && "md:grid-cols-2",
        )}
      >
        {slots.map((slot) => (
          <div key={slotKey(slot)}>{renderSlot(slot)}</div>
        ))}
      </div>

      <div key={listKey} className={cn("md:hidden", recPad)}>
        <div className="overflow-hidden">
          <div
            className="flex transition-transform duration-300 ease-out"
            style={{ transform: `translateX(-${clampedActiveSlide * 100}%)` }}
          >
            {slots.map((slot) => (
              <div key={slotKey(slot)} className="w-full shrink-0 px-1">
                {renderSlot(slot)}
              </div>
            ))}
          </div>
        </div>

        {slots.length > 1 ? (
          <div className="mt-6 flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveSlide((index) => Math.max(0, index - 1))}
              disabled={clampedActiveSlide === 0}
              className="h-10 w-10 p-0"
              text={<ChevronLeft className="h-5 w-5" />}
            />
            <div className="flex items-center gap-1.5">
              {slots.map((slot, index) => {
                const planNumber = index + 1;
                return (
                  <button
                    key={slotKey(slot)}
                    type="button"
                    onClick={() => setActiveSlide(index)}
                    className={cn(
                      "h-2 rounded-full transition-all duration-200",
                      index === clampedActiveSlide
                        ? "bg-primary w-8"
                        : "bg-foreground-lighter hover:bg-foreground-light w-2",
                    )}
                    aria-label={t`Go to plan ${planNumber}`}
                  />
                );
              })}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setActiveSlide((index) => Math.min(lastSlideIndex, index + 1))
              }
              disabled={clampedActiveSlide >= lastSlideIndex}
              className="h-10 w-10 p-0"
              text={<ChevronRight className="h-5 w-5" />}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
