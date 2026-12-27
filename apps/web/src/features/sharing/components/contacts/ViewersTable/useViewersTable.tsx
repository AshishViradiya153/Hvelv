"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Mail } from "@hvelv/ui/components/icons";

import { lockIcon, useAdvancedGate } from "@/features/billing";
import {
  useListPageSetter,
  useViewerTableFilters,
  type DateFilterController,
  type ListValueFilter,
  type VerifiedFilter,
} from "@/features/content";
import type { Viewer } from "@/features/content/server";
import { useRooms } from "@/features/datarooms";
import {
  useAssignTagsFlow,
  useContentTagsColumn,
  useTagFilterNavigation,
} from "@/features/tags";
import { getViewerDisplayLabel } from "@/features/viewer";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";

interface ViewersTableOptions {
  organizationSlug: string;
  lastActivityFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  downloadedFilter: ListValueFilter;
  invitedFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  roomFilter: ListValueFilter;
}

export function useViewersTable({
  organizationSlug,
  lastActivityFilter,
  verifiedFilter,
  downloadedFilter,
  invitedFilter,
  internalFilter,
  roomFilter,
}: ViewersTableOptions) {
  const { t, i18n } = useLingui();
  const translateMessage = useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );
  const exportTimeZone = useResolvedTimezone();
  const [exportOpen, setExportOpen] = useState(false);
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);
  const inviteGate = useAdvancedGate(organizationSlug, "emailInvites");
  const inviteIcon = lockIcon(inviteGate.locked, <Mail className="h-4 w-4" />);
  const { selectedTagIds, toggleTagFilter, clearTagFilter } =
    useTagFilterNavigation();
  const { datarooms } = useRooms({ organizationSlug });
  const { items: activeFilterItems, clearAll: clearViewerTableFilters } =
    useViewerTableFilters({
      dateFilter: lastActivityFilter,
      verifiedFilter,
      selectedTagIds,
      tagOptions: assignTagsFlow.tagOptions,
      removeTagFilter: toggleTagFilter,
      clearTagFilter,
      downloadedFilter,
      invitedFilter,
      internalFilter,
      roomFilter,
      datarooms,
    });
  const { page, setPage } = useTablePageState("page");
  const perPage = useTablePerPageState("perPage", 10);
  const nameSearch = useTableTextFilterState("name");
  const [, setNameSearch] = useQueryState("name");
  const clearAllFilters = useCallback(() => {
    clearViewerTableFilters();
    void setNameSearch(null);
  }, [clearViewerTableFilters, setNameSearch]);
  const { sortParam } = useTableSortState("viewersSort", [
    { id: "lastActivity", desc: true },
  ]);

  const setViewersPage = useListPageSetter("viewers");
  const prevTagIdsRef = useRef<string[] | null>(null);
  useEffect(() => {
    const prev = prevTagIdsRef.current;
    prevTagIdsRef.current = selectedTagIds;
    if (prev === null) return;
    if (prev.join(",") !== selectedTagIds.join(",")) {
      void setViewersPage(1);
    }
  }, [selectedTagIds, setViewersPage]);

  const [archivingViewer, setArchivingViewer] = useState<Viewer | null>(null);
  const [isArchiveOpen, setArchiveOpen] = useState(false);
  const [bulkArchiveViewerIds, setBulkArchiveViewerIds] = useState<
    string[] | null
  >(null);
  const archivedCountRef = useRef(0);
  const [inviteRecipientEmails, setInviteRecipientEmails] = useState<
    string[] | null
  >(null);
  const [loadingInviteEmails, setLoadingInviteEmails] = useState(false);

  const handleArchiveClick = useCallback((viewer: Viewer) => {
    setArchivingViewer(viewer);
    setArchiveOpen(true);
    archivedCountRef.current = 1;
  }, []);

  const assignViewerTags = useCallback(
    (viewer: Viewer) => {
      void assignTagsFlow.openSingle({
        contentType: "viewer",
        id: viewer.id,
        itemLabel: getViewerDisplayLabel(viewer, t`Contact`),
      });
    },
    [assignTagsFlow, t],
  );

  const contentTagsColumn = useContentTagsColumn<Viewer>(
    assignTagsFlow.tagOptions,
    selectedTagIds,
    toggleTagFilter,
    t`Tags`,
    true,
    assignViewerTags,
  );

  return {
    t,
    translateMessage,
    exportTimeZone,
    exportOpen,
    setExportOpen,
    assignTagsFlow,
    inviteGate,
    inviteIcon,
    selectedTagIds,
    datarooms,
    activeFilterItems,
    clearViewerTableFilters,
    clearAllFilters,
    setPage,
    page,
    perPage,
    nameSearch,
    sortParam,
    archivingViewer,
    setArchivingViewer,
    isArchiveOpen,
    setArchiveOpen,
    bulkArchiveViewerIds,
    setBulkArchiveViewerIds,
    archivedCountRef,
    inviteRecipientEmails,
    setInviteRecipientEmails,
    loadingInviteEmails,
    setLoadingInviteEmails,
    handleArchiveClick,
    assignViewerTags,
    contentTagsColumn,
  };
}
