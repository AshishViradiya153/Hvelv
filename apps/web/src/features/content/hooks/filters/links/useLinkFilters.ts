"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { LinkListFilters } from "@/features/content/hooks/filters/links/useLinkListFilters";
import { useTagActiveItems } from "@/features/content/hooks/filters/viewers/useTagActiveItems";
import { LINK_FILTER_DESCRIPTORS } from "@/features/content/shared/filters/linkAdvancedOptions.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  LINK_ALLOW_DOWNLOAD_FILTER,
  LINK_AUDIENCE_FILTER,
  LINK_EXPIRATION_FILTER,
  LINK_STATUS_FILTER,
  type LinkAdvancedToken,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import { LINK_TYPE, type LinkTypeName } from "@/lib/constants/linkTypes";
import {
  createActiveFilterChip,
  formatDateFilterLabel,
} from "@/lib/filters/activeFilterItems";

type LinkFiltersOptions = {
  showDataroomAudienceFilter?: boolean | undefined;
  isDocumentLinks?: boolean | undefined;
  domainOptions?: Array<{ id: string; label: string }> | undefined;
  tagOptions?: ReadonlyArray<{ id: string; name: string }> | undefined;
};

export function useLinkFilters(
  filters: LinkListFilters,
  options: LinkFiltersOptions = {},
): TableActiveFilter[] {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const {
    showDataroomAudienceFilter = false,
    isDocumentLinks = false,
    domainOptions = [],
    tagOptions = [],
  } = options;
  const { created, expires, tag, facets } = filters;
  const {
    status: statusFacet,
    expiration: expirationFacet,
    allowDownload: allowDownloadFacet,
    dataroomAudience: dataroomAudienceFacet,
    linkType: linkTypeFacet,
    allowListQuery,
    blockListQuery,
    advanced: advancedFacet,
    domain: domainFacet,
  } = facets;

  const domainLabelById = useMemo(
    () => new Map(domainOptions.map((option) => [option.id, option.label])),
    [domainOptions],
  );

  const statusLabels = useMemo(
    (): Record<LinkStatusFilter, string> => ({
      [LINK_STATUS_FILTER.ACTIVE]: t`Active`,
      [LINK_STATUS_FILTER.INACTIVE]: t`Inactive`,
    }),
    [t],
  );

  const expirationLabels = useMemo(
    (): Record<LinkExpiresFilter, string> => ({
      [LINK_EXPIRATION_FILTER.EXPIRED]: t`Expired`,
      [LINK_EXPIRATION_FILTER.NO_EXPIRY]: t`No expiration`,
      [LINK_EXPIRATION_FILTER.SCHEDULED]: t`Scheduled`,
    }),
    [t],
  );

  const downloadLabels = useMemo(
    (): Record<LinkDownloadFilter, string> => ({
      [LINK_ALLOW_DOWNLOAD_FILTER.ALLOWED]: t`Download allowed`,
      [LINK_ALLOW_DOWNLOAD_FILTER.NOT_ALLOWED]: t`Download not allowed`,
    }),
    [t],
  );

  const audienceLabels = useMemo(
    (): Record<LinkRoomAudienceFilter, string> => ({
      [LINK_AUDIENCE_FILTER.GENERAL]: t`General links`,
      [LINK_AUDIENCE_FILTER.GROUP]: t`Group links`,
    }),
    [t],
  );

  const linkTypeLabels = useMemo(
    (): Record<LinkTypeName, string> => ({
      [LINK_TYPE.DOCUMENT_LINK]: t`Document links`,
      [LINK_TYPE.DOCUMENT_PERSONAL_LINK]: t`Personal links`,
      [LINK_TYPE.DATAROOM_LINK]: t`Dataroom links`,
      [LINK_TYPE.FILE_REQUEST_LINK]: t`File request links`,
    }),
    [t],
  );

  const advancedLabels = useMemo(() => {
    const map = new Map<LinkAdvancedToken, string>();
    for (const option of LINK_FILTER_DESCRIPTORS) {
      map.set(option.value, t(option.label));
    }
    return map;
  }, [t]);

  const tagItems = useTagActiveItems(tag.selectedIds, tagOptions, tag.toggle);

  return useMemo(() => {
    const items: TableActiveFilter[] = [];
    const removeFilterTooltip = t`Remove filter`;

    for (const tagItem of tagItems) {
      items.push(tagItem);
    }

    if (created.isActive) {
      const label = formatDateFilterLabel(
        t`Created`,
        created.fromIso,
        created.toIso,
        timeZone,
      );
      items.push(
        createActiveFilterChip(
          "created-date",
          label,
          () => created.clearDateFilter(),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    if (expires.isActive) {
      const label = formatDateFilterLabel(
        t`Expires`,
        expires.fromIso,
        expires.toIso,
        timeZone,
      );
      items.push(
        createActiveFilterChip(
          "expires-date",
          label,
          () => expires.clearDateFilter(),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    for (const value of statusFacet.values) {
      items.push(
        createActiveFilterChip(
          `status-${value}`,
          `${t`Status`}: ${statusLabels[value]}`,
          () => statusFacet.toggle(value),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    for (const value of expirationFacet.values) {
      items.push(
        createActiveFilterChip(
          `expiration-${value}`,
          `${t`Expiration`}: ${expirationLabels[value]}`,
          () => expirationFacet.toggle(value),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    for (const value of allowDownloadFacet.values) {
      items.push(
        createActiveFilterChip(
          `download-${value}`,
          downloadLabels[value],
          () => allowDownloadFacet.toggle(value),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    for (const value of domainFacet.values) {
      const label = domainLabelById.get(value) ?? value;
      items.push(
        createActiveFilterChip(
          `domain-${value}`,
          `${t`Domain`}: ${label}`,
          () => domainFacet.toggle(value),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    if (showDataroomAudienceFilter) {
      for (const value of dataroomAudienceFacet.values) {
        items.push(
          createActiveFilterChip(
            `audience-${value}`,
            audienceLabels[value],
            () => dataroomAudienceFacet.toggle(value),
            { removeTooltip: removeFilterTooltip },
          ),
        );
      }
    }

    if (!isDocumentLinks) {
      for (const value of linkTypeFacet.values) {
        items.push(
          createActiveFilterChip(
            `link-type-${value}`,
            linkTypeLabels[value],
            () => linkTypeFacet.toggle(value),
            { removeTooltip: removeFilterTooltip },
          ),
        );
      }
    }

    if (allowListQuery.isActive && allowListQuery.value) {
      const query = allowListQuery.value;
      const fullLabel = `${t`Allow list`}: ${query}`;
      const preview = query.length > 40 ? `${query.slice(0, 40)}…` : query;
      items.push({
        id: "allow-list",
        label: `${t`Allow list`}: ${preview}`,
        tooltip: fullLabel,
        removeTooltip: t`Remove allow list filter`,
        onRemove: () => allowListQuery.clear(),
      });
    }

    if (blockListQuery.isActive && blockListQuery.value) {
      const query = blockListQuery.value;
      const fullLabel = `${t`Block list`}: ${query}`;
      const preview = query.length > 40 ? `${query.slice(0, 40)}…` : query;
      items.push({
        id: "block-list",
        label: `${t`Block list`}: ${preview}`,
        tooltip: fullLabel,
        removeTooltip: t`Remove block list filter`,
        onRemove: () => blockListQuery.clear(),
      });
    }

    for (const value of advancedFacet.values) {
      const label = advancedLabels.get(value) ?? value;
      items.push(
        createActiveFilterChip(
          `advanced-${value}`,
          label,
          () => advancedFacet.toggle(value),
          { removeTooltip: removeFilterTooltip },
        ),
      );
    }

    return items;
  }, [
    advancedFacet,
    advancedLabels,
    allowDownloadFacet,
    allowListQuery,
    audienceLabels,
    blockListQuery,
    created,
    dataroomAudienceFacet,
    domainFacet,
    domainLabelById,
    downloadLabels,
    expirationFacet,
    expirationLabels,
    expires,
    isDocumentLinks,
    linkTypeFacet,
    linkTypeLabels,
    showDataroomAudienceFilter,
    statusFacet,
    statusLabels,
    tagItems,
    t,
    timeZone,
  ]);
}
