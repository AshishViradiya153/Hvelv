"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useAgreements } from "@/features/agreements";
import {
  agreementToOption,
  mergeAgreementsIncluded,
  type AgreementOption,
  type AgreementOptions,
} from "@/features/content/shared/misc/agreements.ts";
import { useResetPageBeyondCount } from "@/features/content/shared/tables/params/pageReset.ts";
import { useServedPage } from "@/features/content/shared/tables/params/servedPage.ts";
import { contentFilterStringParser } from "@/features/content/shared/tables/params/tableNuqs.ts";
import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { invalidateOrgAgreements } from "@/lib/query/invalidation";
import { apiQueryOptions, useOptionSearch } from "@/lib/query/options";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

export const agreementsTabParser = parseAsStringEnum([
  "active",
  "archived",
]).withDefault("active");

const EMPTY_AGREEMENT_OPTIONS: AgreementOption[] = [];
const EMPTY_INCLUDE_AGREEMENT_IDS: string[] = [];

const AGREEMENTS_ACTIVE_PAGE_KEY = "agreementsPage";
const AGREEMENTS_PER_PAGE_KEY = "agreementsPerPage";
const ARCHIVED_PAGE_KEY = "archivedAgreementsPage";
const ARCHIVED_PER_PAGE_KEY = "archivedAgreementsPerPage";
const AGREEMENTS_ACTIVE_SORT_KEY = "agreementsSort";
const ARCHIVED_SORT_KEY = "archivedAgreementsSort";
const AGREEMENTS_DEFAULT_PER_PAGE = 10;

export type AgreementsListTab = "active" | "archived";

const agreementOptionsSchema = z.object({
  agreements: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
      isArchived: z.boolean(),
      type: z.string().nullable(),
      contentType: z.string().nullable(),
    }),
  ),
});

const agreementOptionsResponseSchema = z
  .object({ data: agreementOptionsSchema })
  .transform((v) => v.data);

function pageKeysForTab(tab: AgreementsListTab) {
  return tab === "active"
    ? {
        pageKey: AGREEMENTS_ACTIVE_PAGE_KEY,
        perPageKey: AGREEMENTS_PER_PAGE_KEY,
        sortKey: AGREEMENTS_ACTIVE_SORT_KEY,
      }
    : {
        pageKey: ARCHIVED_PAGE_KEY,
        perPageKey: ARCHIVED_PER_PAGE_KEY,
        sortKey: ARCHIVED_SORT_KEY,
      };
}

function useAgreementsListQuery(tab: AgreementsListTab) {
  const { pageKey, perPageKey, sortKey } = pageKeysForTab(tab);
  const agreementsKeys = QUERY_KEYS.agreements;

  const { page, setPage } = useTablePageState(pageKey);
  const perPage = useTablePerPageState(perPageKey, AGREEMENTS_DEFAULT_PER_PAGE);
  const { sortParam: sort } = useTableSortState(sortKey, [
    { id: "createdAt", desc: true },
  ]);
  const name = useTableTextFilterState("name");
  const createdFromIso = useTableTextFilterState(agreementsKeys.createdFrom);
  const createdToIso = useTableTextFilterState(agreementsKeys.createdTo);
  const ownerId = useTableTextFilterState(agreementsKeys.owner);
  const [hasLinksRaw] = useQueryState(
    agreementsKeys.hasLinks,
    contentFilterStringParser,
  );
  const hasLinksOnly = hasLinksRaw === "1";

  const createdAt = useMemo(
    () => ({
      fromIso: createdFromIso,
      toIso: createdToIso,
    }),
    [createdFromIso, createdToIso],
  );

  const filterKey = useMemo(
    () =>
      [
        tab,
        name,
        createdAt.fromIso,
        createdAt.toIso,
        ownerId,
        hasLinksOnly,
      ].join("|"),
    [tab, name, createdAt.fromIso, createdAt.toIso, ownerId, hasLinksOnly],
  );

  const previousFilterKey = useRef(filterKey);

  useEffect(() => {
    if (previousFilterKey.current === filterKey) return;
    previousFilterKey.current = filterKey;
    if (page !== 1) {
      void setPage(1);
    }
  }, [filterKey, page, setPage]);

  return {
    page,
    setPage,
    perPage,
    name,
    createdAt,
    ownerId,
    hasLinksOnly,
    sort,
    isArchived: tab === "archived",
  };
}

export function useAgreementsTableData(
  organizationSlug: string,
  tab: AgreementsListTab,
  enabled = true,
  organizationId?: string,
) {
  const {
    page,
    setPage,
    perPage,
    name,
    createdAt,
    ownerId,
    hasLinksOnly,
    sort,
    isArchived,
  } = useAgreementsListQuery(tab);

  const listEnabled = enabled && Boolean(organizationSlug || organizationId);

  const {
    agreements,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    isPending,
    isFetching,
    error,
    refetch,
  } = useAgreements({
    organizationSlug,
    organizationId,
    page,
    perPage,
    name,
    createdAt,
    ownerId,
    hasLinksOnly,
    sort,
    isArchived,
    enabled: listEnabled,
  });

  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  return {
    agreements,
    total,
    pageCount,
    perPage,
    isPending: listEnabled && isPending,
    isFetching,
    error,
    refetch,
  };
}

export function useAgreementsPicker(
  organizationSlug: string,
  enabled = true,
  organizationId?: string,
  includeAgreementIds?: string[],
): {
  agreements: AgreementOption[];
  byId: (id: string) => AgreementOption | null;
  search: string;
  setSearch: (value: string) => void;
  isPending: boolean;
} {
  const { search, setSearch, debouncedSearch } = useOptionSearch();
  const includeIds = includeAgreementIds ?? EMPTY_INCLUDE_AGREEMENT_IDS;

  const params = new URLSearchParams();
  if (debouncedSearch) params.set("search", debouncedSearch);
  if (includeIds.length > 0) params.set("includeIds", includeIds.join(","));
  const query = params.toString();
  const url = `/api/v1/agreements/options${query ? `?${query}` : ""}`;

  const { data, isPending } = useQuery({
    ...apiQueryOptions<AgreementOptions>(
      enabled && Boolean(organizationSlug || organizationId)
        ? orgDataKey(url, organizationSlug, organizationId)
        : null,
      "hooks/query/content/useAgreementsPicker:key",
      (url, init) => fetcherSchema(url, agreementOptionsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<AgreementOptions>(
      enabled && Boolean(organizationSlug || organizationId)
        ? orgDataKey(url, organizationSlug, organizationId)
        : null,
    ),
  });

  // A pick must stay resolvable after the search moves past it.
  const seen = useRef(new Map<string, AgreementOption>());
  const agreementsList = data?.agreements;
  useEffect(() => {
    for (const agreement of agreementsList ?? []) {
      seen.current.set(agreement.id, agreement);
    }
  }, [agreementsList]);
  const byId = useCallback(
    (id: string): AgreementOption | null => seen.current.get(id) ?? null,
    [],
  );

  return {
    agreements: data?.agreements ?? EMPTY_AGREEMENT_OPTIONS,
    byId,
    search,
    setSearch,
    isPending: Boolean(isPending),
  };
}

type AgreementsIncludesOptions = OrgScope & {
  baseAgreements: AgreementOption[];
  includeAgreementIds?: string[] | undefined;
  enabled?: boolean | undefined;
};

/** Picker list plus any agreements referenced by ID but outside the picker page. */
export function useAgreementsWithIncluded({
  organizationSlug,
  organizationId,
  baseAgreements,
  includeAgreementIds,
  enabled = true,
}: AgreementsIncludesOptions) {
  const { agreements: includedAgreements, isPending: isPendingIncluded } =
    useAgreements({
      organizationSlug,
      organizationId,
      enabled: enabled && !!includeAgreementIds?.length,
      includeAgreementIds,
    });

  const agreements = useMemo(
    () =>
      mergeAgreementsIncluded(
        baseAgreements,
        includedAgreements.map(agreementToOption),
        includeAgreementIds,
      ),
    [baseAgreements, includedAgreements, includeAgreementIds],
  );

  return { agreements, isPendingIncluded };
}

export function useAgreementsListRefresh(
  organizationSlug: string,
  onMutate?: () => void,
) {
  return useCallback(() => {
    void invalidateOrgAgreements(organizationSlug);
    onMutate?.();
  }, [onMutate, organizationSlug]);
}
