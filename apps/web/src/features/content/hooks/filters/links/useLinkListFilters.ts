"use client";

import { useCallback, useMemo } from "react";
import { useQueryState } from "nuqs";

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import {
  useDateFilter,
  type DateFilterController,
} from "@/features/content/hooks/filters/shared/useDateFilter";
import {
  hasLinkFacetFilters,
  type LinkFacetFilters,
} from "@/features/content/shared/filters/linkFilterParams.ts";
import {
  linkTableStringArrayParser,
  linkTableTextFilterParser,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import {
  EXPIRES_DATE_KEYS,
  type DateFilterIso,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { useTagFilterNavigation } from "@/features/tags";
import {
  groupLinkAdvFilters,
  LINK_FACET_KEYS,
  linkAdvancedFilters,
  linkAudienceFilters,
  linkDownloadFilters,
  linkExpirationFilters,
  parseLinkDomainFilters,
  parseLinkStatusFilters,
  type LinkAdvancedToken,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import {
  parseLinkTypeFilterValues,
  type LinkTypeName,
} from "@/lib/constants/linkTypes";

function facetValuesOrUndefined<T>(values: T[]): T[] | undefined {
  return values.length > 0 ? values : undefined;
}

type FacetFilterController<T extends string> = {
  values: T[];
  isActive: boolean;
  toggle: (value: T) => void;
  clear: () => void;
};

type LinkTableFilterController = {
  value: string | undefined;
  isActive: boolean;
  apply: (value: string) => void;
  clear: () => void;
};

function useLinkTableTextFilter(queryKey: string): LinkTableFilterController {
  const [raw, setRaw] = useQueryState(queryKey, linkTableTextFilterParser);

  const value = useMemo(() => safeTrimOrUndefined(raw), [raw]);
  const isActive = Boolean(value);

  const apply = useCallback(
    (next: string) => {
      const parsed = safeTrimOrUndefined(next);
      void setRaw(parsed ?? null);
    },
    [setRaw],
  );

  const clear = useCallback(() => {
    void setRaw(null);
  }, [setRaw]);

  return { value, isActive, apply, clear };
}

const LINK_TABLE_FACET_PARSERS = {
  [LINK_FACET_KEYS.linkType]: parseLinkTypeFilterValues,
  [LINK_FACET_KEYS.dataroomAudience]: linkAudienceFilters,
  [LINK_FACET_KEYS.status]: parseLinkStatusFilters,
  [LINK_FACET_KEYS.expiration]: linkExpirationFilters,
  [LINK_FACET_KEYS.allowDownload]: linkDownloadFilters,
  [LINK_FACET_KEYS.advanced]: linkAdvancedFilters,
  [LINK_FACET_KEYS.domain]: parseLinkDomainFilters,
} as const;

type LinkTableFacetKey = keyof typeof LINK_TABLE_FACET_PARSERS;

type LinkTableFacet<K extends LinkTableFacetKey> = NonNullable<
  ReturnType<(typeof LINK_TABLE_FACET_PARSERS)[K]>
>[number];

function useLinkTableFacetFilter<K extends LinkTableFacetKey>(
  queryKey: K,
): FacetFilterController<LinkTableFacet<K>> {
  const [raw, setRaw] = useQueryState(queryKey, linkTableStringArrayParser);

  const values = useMemo((): LinkTableFacet<K>[] => {
    return LINK_TABLE_FACET_PARSERS[queryKey](raw ?? []) ?? [];
  }, [queryKey, raw]);

  const isActive = values.length > 0;

  const toggle = useCallback(
    (value: LinkTableFacet<K>) => {
      const next = values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value];
      void setRaw(next.length > 0 ? next : null);
    },
    [setRaw, values],
  );

  const clear = useCallback(() => {
    void setRaw(null);
  }, [setRaw]);

  return { values, isActive, toggle, clear };
}

export type LinkListFilters = {
  created: DateFilterController;
  expires: DateFilterController;
  createdDateFilter: DateFilterIso;
  expiresDateFilter: DateFilterIso;
  facetFilters: LinkFacetFilters;
  isAnyFilterActive: boolean;
  tag: {
    selectedIds: string[];
    toggle: (id: string) => void;
    clear: () => void;
  };
  facets: {
    linkType: FacetFilterController<LinkTypeName>;
    dataroomAudience: FacetFilterController<LinkRoomAudienceFilter>;
    status: FacetFilterController<LinkStatusFilter>;
    expiration: FacetFilterController<LinkExpiresFilter>;
    allowDownload: FacetFilterController<LinkDownloadFilter>;
    allowListQuery: LinkTableFilterController;
    blockListQuery: LinkTableFilterController;
    advanced: FacetFilterController<LinkAdvancedToken>;
    domain: FacetFilterController<string>;
  };
  clearAllFilters: () => void;
};

export function useLinkListFilters(): LinkListFilters {
  const created = useDateFilter("links");
  const expires = useDateFilter({
    keys: EXPIRES_DATE_KEYS,
  });
  const { selectedTagIds, toggleTagFilter, clearTagFilter } =
    useTagFilterNavigation();

  const linkType = useLinkTableFacetFilter(LINK_FACET_KEYS.linkType);
  const dataroomAudience = useLinkTableFacetFilter(
    LINK_FACET_KEYS.dataroomAudience,
  );
  const status = useLinkTableFacetFilter(LINK_FACET_KEYS.status);
  const expiration = useLinkTableFacetFilter(LINK_FACET_KEYS.expiration);
  const allowDownload = useLinkTableFacetFilter(LINK_FACET_KEYS.allowDownload);
  const advanced = useLinkTableFacetFilter(LINK_FACET_KEYS.advanced);
  const domain = useLinkTableFacetFilter(LINK_FACET_KEYS.domain);
  const allowListQuery = useLinkTableTextFilter(LINK_FACET_KEYS.allowListQuery);
  const blockListQuery = useLinkTableTextFilter(LINK_FACET_KEYS.blockListQuery);

  const facetFilters = useMemo((): LinkFacetFilters => {
    return {
      linkType: facetValuesOrUndefined(linkType.values),
      dataroomAudience: facetValuesOrUndefined(dataroomAudience.values),
      linkStatus: facetValuesOrUndefined(status.values),
      linkExpiration: facetValuesOrUndefined(expiration.values),
      allowDownload: facetValuesOrUndefined(allowDownload.values),
      allowListQuery: allowListQuery.value,
      blockListQuery: blockListQuery.value,
      advanced: groupLinkAdvFilters(facetValuesOrUndefined(advanced.values)),
      domain: facetValuesOrUndefined(domain.values),
    };
  }, [
    advanced.values,
    allowDownload.values,
    allowListQuery.value,
    blockListQuery.value,
    dataroomAudience.values,
    domain.values,
    expiration.values,
    linkType.values,
    status.values,
  ]);

  const isAnyFilterActive =
    created.isActive ||
    expires.isActive ||
    selectedTagIds.length > 0 ||
    hasLinkFacetFilters(facetFilters);

  const clearAllFilters = useCallback(() => {
    created.clearDateFilter();
    expires.clearDateFilter();
    clearTagFilter();
    linkType.clear();
    dataroomAudience.clear();
    status.clear();
    expiration.clear();
    allowDownload.clear();
    allowListQuery.clear();
    blockListQuery.clear();
    advanced.clear();
    domain.clear();
  }, [
    advanced,
    allowDownload,
    allowListQuery,
    blockListQuery,
    clearTagFilter,
    created,
    dataroomAudience,
    domain,
    expiration,
    expires,
    linkType,
    status,
  ]);

  return {
    created,
    expires,
    createdDateFilter: created.dateFilter,
    expiresDateFilter: expires.dateFilter,
    facetFilters,
    isAnyFilterActive,
    tag: {
      selectedIds: selectedTagIds,
      toggle: toggleTagFilter,
      clear: clearTagFilter,
    },
    facets: {
      linkType,
      dataroomAudience,
      status,
      expiration,
      allowDownload,
      allowListQuery,
      blockListQuery,
      advanced,
      domain,
    },
    clearAllFilters,
  };
}
