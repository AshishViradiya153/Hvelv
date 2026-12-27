"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import {
  useDateFilter,
  type DateFilterController,
} from "@/features/content/hooks/filters/shared/useDateFilter";
import { useDateItems } from "@/features/content/hooks/filters/shared/useDateItems";
import type { ListValueFilter } from "@/features/content/hooks/filters/shared/useListValueFilter";
import {
  contentFilterStringParser,
  flushNuqsUpdates,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import { memberLabel, type MemberOption } from "@/features/organization";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import {
  createActiveFilterChip,
  mergeActiveFilterItems,
} from "@/lib/filters/activeFilterItems";

export type AgreementsFilters = {
  createdDate: DateFilterController;
  owner: ListValueFilter;
  hasLinks: { isActive: boolean; toggle: () => void; clear: () => void };
  items: TableActiveFilter[];
  clearAll: () => void;
};

/** Page resets live in `useAgreementsListQuery`; these only write URL params. */
export function useAgreementsFilters(
  members: MemberOption[],
): AgreementsFilters {
  const { t } = useLingui();
  const createdDate = useDateFilter("agreements");
  const [ownerId, setOwnerId] = useQueryState(
    QUERY_KEYS.agreements.owner,
    contentFilterStringParser,
  );
  const [hasLinksValue, setHasLinksValue] = useQueryState(
    QUERY_KEYS.agreements.hasLinks,
    contentFilterStringParser,
  );

  const setOwner = useCallback(
    (next: string | null) => flushNuqsUpdates(setOwnerId(next)),
    [setOwnerId],
  );
  const clearOwner = useCallback(
    () => flushNuqsUpdates(setOwnerId(null)),
    [setOwnerId],
  );

  const hasLinksActive = hasLinksValue === "1";
  const toggleHasLinks = useCallback(
    () => flushNuqsUpdates(setHasLinksValue(hasLinksActive ? null : "1")),
    [hasLinksActive, setHasLinksValue],
  );
  const clearHasLinks = useCallback(
    () => flushNuqsUpdates(setHasLinksValue(null)),
    [setHasLinksValue],
  );

  const owner: ListValueFilter = useMemo(
    () => ({
      value: ownerId ?? undefined,
      isActive: Boolean(ownerId),
      set: setOwner,
      clear: clearOwner,
    }),
    [clearOwner, ownerId, setOwner],
  );

  const hasLinks = useMemo(
    () => ({
      isActive: hasLinksActive,
      toggle: toggleHasLinks,
      clear: clearHasLinks,
    }),
    [clearHasLinks, hasLinksActive, toggleHasLinks],
  );

  const dateItems = useDateItems(createdDate, {
    id: "agreements-created",
    dateLabel: t`Created`,
    removeTooltip: t`Remove created date filter`,
  });

  const ownerItems = useMemo<TableActiveFilter[]>(() => {
    if (!owner.value) return [];
    const member = members.find((m) => m.id === owner.value);
    const label = member ? memberLabel(member) : owner.value;
    return [
      createActiveFilterChip(
        "agreements-owner",
        `${t`Created by`}: ${label}`,
        owner.clear,
        { removeTooltip: t`Remove created-by filter` },
      ),
    ];
  }, [members, owner, t]);

  const hasLinksItems = useMemo<TableActiveFilter[]>(() => {
    if (!hasLinks.isActive) return [];
    return [
      createActiveFilterChip(
        "agreements-has-links",
        t`Has links`,
        hasLinks.clear,
        { removeTooltip: t`Remove has-links filter` },
      ),
    ];
  }, [hasLinks, t]);

  const items = useMemo(
    () => mergeActiveFilterItems(dateItems, ownerItems, hasLinksItems),
    [dateItems, ownerItems, hasLinksItems],
  );

  const clearAll = useCallback(() => {
    createdDate.clearDateFilter();
    owner.clear();
    hasLinks.clear();
  }, [createdDate, owner, hasLinks]);

  return { createdDate, owner, hasLinks, items, clearAll };
}
