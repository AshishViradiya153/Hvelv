/* @license Enterprise */

"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type { PlanUpdatePreview } from "@hvelv/stripe/catalog";

import { fetchPlanPreview } from "@/features/billing/shared/billingClient.ts";
import type { PlanSelection } from "@/features/billing/shared/types";
import { useOrg } from "@/features/organization";

export type PreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: PlanUpdatePreview }
  | { status: "error"; retry: () => void };

export function usePlanUpdatePreview(
  selection: PlanSelection | null,
  open: boolean,
): PreviewState {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { slug: organizationSlug, organizationId } = useOrg();
  const planKey = selection?.planKey ?? null;
  const interval = selection?.interval ?? null;
  const currency = selection?.currency ?? null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- locale is in the key; the i18n instance itself is stable */
  const query = useQuery({
    queryKey: [
      "plan-update-preview",
      organizationSlug,
      organizationId,
      planKey,
      interval,
      currency,
      i18n.locale,
    ],
    enabled: open && planKey != null && interval != null && currency != null,
    // Proration depends on live seat counts and the current period; never show a cached estimate.
    staleTime: 0,
    // No retry override: global shouldRetry (status-aware) applies.
    queryFn: ({ signal }) =>
      fetchPlanPreview(
        {
          planKey: planKey as PlanSelection["planKey"],
          interval: interval as PlanSelection["interval"],
          currency: currency as PlanSelection["currency"],
        },
        tr,
        { signal },
      ),
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  if (!open || planKey == null || interval == null || currency == null) {
    return { status: "idle" };
  }
  if (query.isPending) return { status: "loading" };
  if (query.isError) {
    return { status: "error", retry: () => void query.refetch() };
  }
  return { status: "ready", data: query.data };
}
