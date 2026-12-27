"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import {
  RECENT_VISITS_PAGE_KEY,
  RECENT_VISITS_VERIFIED_KEY,
} from "@/features/analytics";
import { useListPageSetter } from "@/features/content/hooks/filters/shared/useListPageSetter";
import {
  flushNuqsUpdates,
  listPageParser,
  verifiedParamParser,
  type NuqsUpdate,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import { VERIFIED_VALUE } from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";

export type VerifiedFilter = {
  isActive: boolean;
  toggle: () => void;
  clear: () => void;
};

export type VerifiedTarget =
  "documentVisits" | "documentAnalytics" | "viewers" | "recentVisits";

// Read lazily: the recent-visits key lives in the analytics barrel, which can
// be mid-evaluation while this module initializes (content ⇄ analytics cycle).
function targetParamKey(target: VerifiedTarget): string {
  switch (target) {
    case "documentVisits":
      return QUERY_KEYS.documentVisits.verifiedOnly;
    case "documentAnalytics":
      return QUERY_KEYS.documentAnalytics.verifiedOnly;
    case "viewers":
      return QUERY_KEYS.viewers.verifiedOnly;
    case "recentVisits":
      return RECENT_VISITS_VERIFIED_KEY;
  }
}

function useVerifiedState(
  paramKey: string,
  resetPage?: () => NuqsUpdate,
): VerifiedFilter {
  const [value, setValue] = useQueryState(paramKey, verifiedParamParser);
  const isActive = value === VERIFIED_VALUE;

  const toggle = useCallback(() => {
    const next = isActive ? null : VERIFIED_VALUE;
    const updates = [setValue(next)];
    if (resetPage) updates.push(resetPage());
    flushNuqsUpdates(...updates);
  }, [isActive, resetPage, setValue]);

  const clear = useCallback(() => {
    const updates = [setValue(null)];
    if (resetPage) updates.push(resetPage());
    flushNuqsUpdates(...updates);
  }, [resetPage, setValue]);

  return { isActive, toggle, clear };
}

export function useVerifiedFilter(target: VerifiedTarget): VerifiedFilter {
  const setVisitsPage = useListPageSetter("documentVisits");
  const setViewersPage = useListPageSetter("viewers");
  const [, setRecentPage] = useQueryState(
    RECENT_VISITS_PAGE_KEY,
    listPageParser,
  );

  const resetPage = useCallback((): NuqsUpdate => {
    switch (target) {
      case "documentVisits":
        return setVisitsPage(1);
      case "viewers":
        return setViewersPage(1);
      case "recentVisits":
        return setRecentPage(1);
      case "documentAnalytics":
      default:
        return Promise.resolve(new URLSearchParams());
    }
  }, [setRecentPage, setVisitsPage, setViewersPage, target]);

  return useVerifiedState(
    targetParamKey(target),
    target === "documentAnalytics" ? undefined : resetPage,
  );
}

export function useVerifiedFilterKey(
  paramKey: string,
  pageKey?: string,
): VerifiedFilter {
  const [, setPage] = useQueryState(
    pageKey ?? "__verifiedPage",
    listPageParser,
  );

  const resetPage = useCallback((): NuqsUpdate => {
    if (!pageKey) return Promise.resolve(new URLSearchParams());
    return setPage(1);
  }, [pageKey, setPage]);

  return useVerifiedState(paramKey, pageKey ? resetPage : undefined);
}

export function useVerifiedChips(
  verified?: VerifiedFilter,
): TableActiveFilter[] {
  const { t } = useLingui();

  return useMemo(() => {
    if (!verified?.isActive) return [];

    return [
      createActiveFilterChip(
        "verified-viewer",
        t`Verified viewer`,
        verified.clear,
        { removeTooltip: t`Remove verified viewer filter` },
      ),
    ];
  }, [verified?.clear, verified?.isActive, t]);
}
