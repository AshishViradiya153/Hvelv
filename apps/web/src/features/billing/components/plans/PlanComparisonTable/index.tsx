"use client";

import * as React from "react";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";

import {
  PLAN_ORDER,
  type BillingCurrency,
  type BillingInterval,
  type ComparisonFeatureKey,
  type PlanKey,
} from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import {
  filterComparisonAddons,
  filterComparisonCategories,
} from "@/features/billing/shared/plans/planComparisonFilter";
import {
  COMPARISON_FEATURE_MSGS,
  COMPARISON_TOOLTIP_MSGS,
  comparisonMsg,
} from "@/features/billing/shared/plans/planComparisonMsgs";

import { usePlanMsgs } from "../usePlanMsgs";
import { ComparisonToolbar } from "./ComparisonToolbar";
import { FeatureCategoryRow } from "./FeatureCategoryRow";
import { FeatureRow } from "./FeatureRow";
import { HighlightBanner } from "./HighlightBanner";
import { PlanColumnHeaderCell } from "./PlanColumnHeaderCell";
import { PlanComparisonAddonsSection } from "./PlanComparisonAddonsSection";
import { PlanComparisonFooterRow } from "./PlanComparisonFooterRow";
import {
  FEATURE_COL,
  FEATURE_COL_PX,
  PLAN_COL_PX,
  recommendedComparisonPlan,
  STICKY_BAR,
  TABLE_CLASS,
  tablePixelWidth,
} from "./planComparisonHelpers";
import { usePlanComparisonTable } from "./usePlanComparisonTable";

const ADDON_LABEL_MSGS = {
  extraUsers: msg`Extra users`,
  privateS3: msg`Private S3 storage`,
};

function TableColgroup({ planCount }: { planCount: number }) {
  return (
    <colgroup>
      <col style={{ width: FEATURE_COL_PX }} />
      {Array.from({ length: planCount }, (_, i) => (
        <col key={i} style={{ width: PLAN_COL_PX }} />
      ))}
    </colgroup>
  );
}

interface PlanComparisonTableProps {
  currentPlanKey?: PlanKey | undefined;
  recPlanKey?: PlanKey | undefined;
  loadingPlanKey?: PlanKey | null | undefined;
  onSelectPlan?: ((planKey: PlanKey) => void) | undefined;
  /** Rows to point at: the feature the viewer tried to unlock. */
  highlightKeys?: readonly ComparisonFeatureKey[] | undefined;
  /** When opened from a feature gate, only these plans satisfy the gate. */
  allowedPlanKeys?: readonly PlanKey[] | undefined;
  intent?: "subscribe" | "update" | undefined;
  interval?: BillingInterval | undefined;
  currency?: BillingCurrency | undefined;
}

export function PlanComparisonTable({
  currentPlanKey,
  recPlanKey,
  loadingPlanKey = null,
  onSelectPlan,
  highlightKeys,
  allowedPlanKeys,
  intent,
  interval = "month",
  currency = "usd",
}: PlanComparisonTableProps) {
  const messages = usePlanMsgs();
  const { i18n } = useLingui();
  const {
    isStuck,
    expandedSections,
    allExpanded,
    searchQuery,
    setSearchQuery,
    differencesOnly,
    setDifferencesOnly,
    toggleSection,
    toggleAll,
    headerScrollRef,
    bodyScrollRef,
    stickySentinelRef,
    stickyBarRef,
    syncHorizontalScroll,
    scrollToHighlighted,
  } = usePlanComparisonTable(highlightKeys);
  const visiblePlans = PLAN_ORDER;
  const recommendedPlan = recommendedComparisonPlan(recPlanKey);

  const tableWidthPx = tablePixelWidth(visiblePlans.length);
  const tableStyle = {
    width: "100%",
    minWidth: tableWidthPx,
  } as const;

  const ctaProps = {
    currentPlanKey,
    loadingPlanKey,
    onSelectPlan,
    allowedPlanKeys,
    intent,
    messages,
  } as const;

  const categories = filterComparisonCategories({
    differencesOnly,
    searchQuery,
    translateFeature: (text) =>
      i18n._(comparisonMsg(COMPARISON_FEATURE_MSGS, text)),
    translateTooltip: (text) =>
      i18n._(comparisonMsg(COMPARISON_TOOLTIP_MSGS, text)),
  });
  const addonRows = filterComparisonAddons({
    differencesOnly,
    searchQuery,
    labels: {
      extraUsers: i18n._(ADDON_LABEL_MSGS.extraUsers),
      privateS3: i18n._(ADDON_LABEL_MSGS.privateS3),
    },
  });

  return (
    <div className="w-full min-w-0">
      <div
        ref={stickySentinelRef}
        aria-hidden
        className="pointer-events-none h-px w-full"
      />
      <div
        ref={stickyBarRef}
        className={cn(STICKY_BAR, "bg-background overflow-visible")}
      >
        <ComparisonToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          differencesOnly={differencesOnly}
          onDifferencesOnlyChange={setDifferencesOnly}
          allExpanded={allExpanded}
          onToggleAll={toggleAll}
        />
        <div
          ref={headerScrollRef}
          onScroll={() => syncHorizontalScroll("header")}
          className="w-full overflow-x-auto overflow-y-visible pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <table className={TABLE_CLASS} style={tableStyle}>
            <caption className="sr-only">
              <Trans>
                Compare Hvelv plans by feature. Columns are plans; rows are
                capabilities.
              </Trans>
            </caption>
            <TableColgroup planCount={visiblePlans.length} />
            <thead>
              <tr>
                <th
                  scope="col"
                  className={cn(
                    FEATURE_COL,
                    "border-border z-40 border-r border-b px-3 py-5 text-left align-bottom sm:px-5",
                  )}
                >
                  <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    {messages.comparisonFeatureColumn}
                  </span>
                </th>
                {visiblePlans.map((planKey) => (
                  <PlanColumnHeaderCell
                    key={planKey}
                    planKey={planKey}
                    planLabel={messages.planNames[planKey]}
                    isRecommended={planKey === recommendedPlan}
                    interval={interval}
                    currency={currency}
                    {...ctaProps}
                  />
                ))}
              </tr>
            </thead>
          </table>
        </div>
        <HighlightBanner
          highlightKeys={highlightKeys}
          onJump={scrollToHighlighted}
        />
        {isStuck ? (
          <div
            aria-hidden
            className="from-background pointer-events-none absolute inset-x-0 top-full z-10 h-6 bg-linear-to-b to-transparent"
          />
        ) : null}
      </div>

      <div
        ref={bodyScrollRef}
        onScroll={() => syncHorizontalScroll("body")}
        className="w-full overflow-x-auto"
      >
        <table className={TABLE_CLASS} style={tableStyle}>
          <TableColgroup planCount={visiblePlans.length} />
          <thead className="sr-only">
            <tr>
              <th scope="col">{messages.comparisonFeatureColumn}</th>
              {visiblePlans.map((planKey) => (
                <th key={planKey} scope="col">
                  {messages.planNames[planKey]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.length === 0 ? (
              <tr>
                <td
                  colSpan={visiblePlans.length + 1}
                  className="text-muted-foreground px-5 py-12 text-center text-sm"
                >
                  {messages.noFeaturesFound}
                </td>
              </tr>
            ) : (
              categories.map((category) => {
                const isExpanded = expandedSections.has(category.title);
                return (
                  <React.Fragment key={category.title}>
                    <FeatureCategoryRow
                      title={category.title}
                      isExpanded={isExpanded}
                      onToggle={toggleSection}
                      visiblePlans={visiblePlans}
                      recommendedPlan={recommendedPlan}
                    />
                    {isExpanded &&
                      category.features.map((feature) => (
                        <FeatureRow
                          key={feature.key}
                          feature={feature}
                          visiblePlans={visiblePlans}
                          recommendedPlan={recommendedPlan}
                          isHighlighted={
                            highlightKeys?.includes(feature.key) ?? false
                          }
                        />
                      ))}
                  </React.Fragment>
                );
              })
            )}
            <PlanComparisonAddonsSection
              rows={addonRows}
              visiblePlans={visiblePlans}
              recommendedPlan={recommendedPlan}
              interval={interval}
              currency={currency}
            />
            <PlanComparisonFooterRow
              visiblePlans={visiblePlans}
              recommendedPlan={recommendedPlan}
              {...ctaProps}
            />
          </tbody>
        </table>
      </div>
    </div>
  );
}
