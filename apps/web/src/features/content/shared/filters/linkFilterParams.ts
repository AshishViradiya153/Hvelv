import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import {
  readSearchParamAll,
  readSearchParamString,
  type SearchParamSource,
} from "@/features/content/shared/tables/params/tableParams.ts";
import {
  encodeLinkAdvFilters,
  groupLinkAdvFilters,
  hasLinkAdvancedFilters,
  LINK_FACET_KEYS,
  linkAdvancedFilters,
  linkAudienceFilters,
  linkDownloadFilters,
  linkExpirationFilters,
  parseLinkDomainFilters,
  parseLinkStatusFilters,
  type LinkAdvancedFilters,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import {
  LINK_TYPE,
  parseLinkTypeFilterValues,
  type LinkTypeName,
} from "@/lib/constants/linkTypes";

export type LinkFacetFilters = {
  linkType?: LinkTypeName[] | undefined;
  dataroomAudience?: LinkRoomAudienceFilter[] | undefined;
  linkStatus?: LinkStatusFilter[] | undefined;
  linkExpiration?: LinkExpiresFilter[] | undefined;
  allowDownload?: LinkDownloadFilter[] | undefined;
  allowListQuery?: string | undefined;
  blockListQuery?: string | undefined;
  advanced?: LinkAdvancedFilters | undefined;
  domain?: string[] | undefined;
};

export function resolveLinkFacetFilters(
  source: SearchParamSource,
): LinkFacetFilters {
  return {
    linkType: parseLinkTypeFilterValues(
      readSearchParamAll(source, LINK_FACET_KEYS.linkType),
    ),
    dataroomAudience: linkAudienceFilters(
      readSearchParamAll(source, LINK_FACET_KEYS.dataroomAudience),
    ),
    linkStatus: parseLinkStatusFilters(
      readSearchParamAll(source, LINK_FACET_KEYS.status),
    ),
    linkExpiration: linkExpirationFilters(
      readSearchParamAll(source, LINK_FACET_KEYS.expiration),
    ),
    allowDownload: linkDownloadFilters(
      readSearchParamAll(source, LINK_FACET_KEYS.allowDownload),
    ),
    allowListQuery: safeTrimOrUndefined(
      readSearchParamString(source, LINK_FACET_KEYS.allowListQuery),
    ),
    blockListQuery: safeTrimOrUndefined(
      readSearchParamString(source, LINK_FACET_KEYS.blockListQuery),
    ),
    advanced: groupLinkAdvFilters(
      linkAdvancedFilters(readSearchParamAll(source, LINK_FACET_KEYS.advanced)),
    ),
    domain: parseLinkDomainFilters(
      readSearchParamAll(source, LINK_FACET_KEYS.domain),
    ),
  };
}

export function hasLinkFacetFilters(
  filters: LinkFacetFilters | undefined,
): boolean {
  if (!filters) return false;
  return Boolean(
    filters.linkType?.length ||
    filters.dataroomAudience?.length ||
    filters.linkStatus?.length ||
    filters.linkExpiration?.length ||
    filters.allowDownload?.length ||
    filters.allowListQuery ||
    filters.blockListQuery ||
    hasLinkAdvancedFilters(filters.advanced) ||
    filters.domain?.length,
  );
}

function linkFacetFilterUrlParams(
  filters: LinkFacetFilters | undefined,
): Record<string, string | string[] | undefined> {
  const resolved = filters ?? {};
  return {
    [LINK_FACET_KEYS.linkType]: resolved.linkType,
    [LINK_FACET_KEYS.dataroomAudience]: resolved.dataroomAudience,
    [LINK_FACET_KEYS.status]: resolved.linkStatus,
    [LINK_FACET_KEYS.expiration]: resolved.linkExpiration,
    [LINK_FACET_KEYS.allowDownload]: resolved.allowDownload,
    [LINK_FACET_KEYS.allowListQuery]: resolved.allowListQuery,
    [LINK_FACET_KEYS.blockListQuery]: resolved.blockListQuery,
    [LINK_FACET_KEYS.advanced]: resolved.advanced
      ? encodeLinkAdvFilters(resolved.advanced)
      : undefined,
    [LINK_FACET_KEYS.domain]: resolved.domain,
  };
}

export function appendLinkFacetFilters(
  params: URLSearchParams,
  filters: LinkFacetFilters | undefined,
): void {
  for (const [paramKey, value] of Object.entries(
    linkFacetFilterUrlParams(filters),
  )) {
    if (!value) continue;
    if (Array.isArray(value)) {
      for (const entry of value) {
        params.append(paramKey, entry);
      }
      continue;
    }
    params.set(paramKey, value);
  }
}

function omitFacetKeys(
  facetFilters: LinkFacetFilters | undefined,
  keys: (keyof LinkFacetFilters)[],
): LinkFacetFilters | undefined {
  if (!facetFilters) {
    return facetFilters;
  }
  const next = { ...facetFilters };
  for (const key of keys) {
    delete next[key];
  }
  return hasLinkFacetFilters(next) ? next : undefined;
}

export function mergeLinkFacetFilters(
  facetFilters: LinkFacetFilters | undefined,
  context: {
    fileRequestMode?: boolean | undefined;
    isDocumentLinks?: boolean | undefined;
  },
): LinkFacetFilters | undefined {
  let merged = facetFilters;
  if (context.isDocumentLinks) {
    merged = omitFacetKeys(merged, ["linkType", "dataroomAudience"]);
  } else if (context.fileRequestMode) {
    merged = omitFacetKeys(merged, ["dataroomAudience"]);
  }

  if (!context.fileRequestMode) {
    return merged;
  }

  const linkType =
    merged?.linkType && merged.linkType.length > 0
      ? merged.linkType
      : [LINK_TYPE.FILE_REQUEST_LINK];
  return { ...merged, linkType };
}

type LinkTableFilterActiveInput = {
  created: { isActive: boolean };
  expires: { isActive: boolean };
  isAnyFilterActive: boolean;
  tag: { selectedIds: string[] };
  facets: {
    status: { isActive: boolean };
    expiration: { isActive: boolean };
    allowDownload: { isActive: boolean };
    advanced: { isActive: boolean };
    allowListQuery: { isActive: boolean };
    blockListQuery: { isActive: boolean };
    linkType: { isActive: boolean };
    dataroomAudience: { isActive: boolean };
    domain: { isActive: boolean };
  };
};

export function isLinkListFilterActive(
  filters: LinkTableFilterActiveInput,
  context: { isDocumentLinks?: boolean | undefined },
): boolean {
  if (!context.isDocumentLinks) {
    return filters.isAnyFilterActive;
  }
  return (
    filters.created.isActive ||
    filters.expires.isActive ||
    filters.tag.selectedIds.length > 0 ||
    filters.facets.status.isActive ||
    filters.facets.expiration.isActive ||
    filters.facets.allowDownload.isActive ||
    filters.facets.allowListQuery.isActive ||
    filters.facets.blockListQuery.isActive ||
    filters.facets.advanced.isActive ||
    filters.facets.domain.isActive
  );
}
