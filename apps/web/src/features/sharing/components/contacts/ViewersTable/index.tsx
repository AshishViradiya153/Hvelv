"use client";

import { useCallback, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { ViewersTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import type {
  DateFilterController,
  ListValueFilter,
  VerifiedFilter,
} from "@/features/content";
import type { Viewer } from "@/features/content/server";
import { AssignTagsDialogHost } from "@/features/tags";
import { contactEmailsForInvite } from "@/lib/actions/contactInvite";
import { invalidateOrgUrls } from "@/lib/query/invalidation";

import { ArchiveDialog } from "../ArchiveDialog";
import { LinkInviteDialog } from "../LinkInviteDialog";
import { ViewersFiltersButton } from "../ViewersFiltersButton";
import { ActionBar } from "./ActionBar";
import { Header } from "./Header";
import { useViewersTable } from "./useViewersTable";
import { useViewersTableColumns } from "./useViewersTableColumns";

interface ViewersTableProps {
  viewers: Viewer[];
  total: number;
  pageCount: number;
  organizationSlug: string;
  organizationId: string;
  organizationName: string;
  isArchived: boolean;
  lastActivityFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  downloadedFilter: ListValueFilter;
  invitedFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  roomFilter: ListValueFilter;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  emptyState?: ReactNode | undefined;
}

export function ViewersTable({
  viewers,
  total,
  pageCount,
  organizationSlug,
  organizationId,
  organizationName,
  isArchived,
  lastActivityFilter,
  verifiedFilter,
  downloadedFilter,
  invitedFilter,
  internalFilter,
  roomFilter,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
  emptyState,
}: ViewersTableProps) {
  const { t } = useLingui();
  const data = useViewersTable({
    organizationSlug,
    lastActivityFilter,
    verifiedFilter,
    downloadedFilter,
    invitedFilter,
    internalFilter,
    roomFilter,
  });

  const columns = useViewersTableColumns({
    organizationSlug,
    isArchived,
    translateMessage: data.translateMessage,
    contentTagsColumn: data.contentTagsColumn,
    handleArchiveClick: data.handleArchiveClick,
    assignViewerTags: data.assignViewerTags,
  });

  const { table } = useDataTable({
    data: viewers,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: data.perPage,
      },
      sorting: [{ id: "lastActivity", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => row.id,
    selectionScopeKey: `viewers:${organizationSlug}:${
      isArchived ? "archived" : "active"
    }`,
    queryKeys: {
      page: "page",
      perPage: "perPage",
      sort: "viewersSort",
    },
  });

  const handleSendInviteClick = useCallback(() => {
    data.inviteGate.guard(() => {
      const selected = table
        .getFilteredSelectedRowModel()
        .rows.map((r) => r.original);
      if (selected.length === 0) return;

      const emails = selected.flatMap((viewer) => {
        const email = viewer.email.trim().toLowerCase();
        return email ? [email] : [];
      });
      if (emails.length === 0) {
        toast.error(t`Selected contacts have no email addresses`);
        return;
      }
      data.setInviteRecipientEmails(emails);
    });
  }, [data, table, t]);

  const handleFilteredContactsClick = useCallback(() => {
    if (data.selectedTagIds.length === 0 || isArchived) return;
    data.inviteGate.guard(() => {
      void (async () => {
        data.setLoadingInviteEmails(true);
        try {
          const result = await contactEmailsForInvite({
            organizationId: asOrganizationId(organizationId),
            tagIds: data.selectedTagIds,
            isArchived: false,
          });
          if (!result.success) {
            toast.error(result.error);
            return;
          }
          if (result.data.emails.length === 0) {
            toast.error(t`No contacts with email addresses match this tag`);
            return;
          }
          data.setInviteRecipientEmails(result.data.emails);
        } finally {
          data.setLoadingInviteEmails(false);
        }
      })();
    });
  }, [data, isArchived, organizationId, t]);

  const handleBulkAssignTagsClick = useCallback(() => {
    const selected = table
      .getFilteredSelectedRowModel()
      .rows.map((r) => r.original);
    if (selected.length === 0) return;
    data.assignTagsFlow.openBulk({
      targets: selected.map((viewer) => ({
        contentType: "viewer" as const,
        id: viewer.id,
      })),
      countLabel: "contact",
    });
  }, [data, table]);

  const handleBulkArchiveClick = useCallback(() => {
    const selected = table
      .getFilteredSelectedRowModel()
      .rows.map((r) => r.original);

    if (selected.length === 0) {
      return;
    }

    data.setBulkArchiveViewerIds(selected.map((v: Viewer) => v.id));
    data.archivedCountRef.current = selected.length;
  }, [data, table]);

  const handleArchiveSuccess = useCallback(() => {
    void invalidateOrgUrls(`/api/v1/viewers`, organizationSlug);
    data.setArchiveOpen(false);
    data.setArchivingViewer(null);
    data.setBulkArchiveViewerIds(null);
    table.resetRowSelection();

    if (data.page > 1) {
      const remainingTotal = Math.max(0, total - data.archivedCountRef.current);
      const lastPage = Math.max(1, Math.ceil(remainingTotal / data.perPage));
      if (data.page > lastPage) {
        void data.setPage(lastPage);
      }
    }

    data.archivedCountRef.current = 0;
  }, [data, organizationSlug, table, total]);

  return (
    <>
      <Header
        total={total}
        countSkeleton={isLoading}
        disabled={isLoading}
        exportOpen={data.exportOpen}
        setExportOpen={data.setExportOpen}
        exportTimeZone={data.exportTimeZone}
        verifiedFilter={verifiedFilter}
        isArchived={isArchived}
        search={data.nameSearch}
        selectedTagIds={data.selectedTagIds}
        sort={data.sortParam}
        lastActivityFilter={lastActivityFilter}
        downloadedFilter={downloadedFilter}
        invitedFilter={invitedFilter}
        internalFilter={internalFilter}
        roomFilter={roomFilter}
        loadingInviteEmails={data.loadingInviteEmails}
        inviteIcon={data.inviteIcon}
        onEmailFilteredContacts={handleFilteredContactsClick}
      />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={viewers.length > 0}
          fallback={t`Contacts could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isLoading || isFetching || undefined}
        isLoading={isLoading}
        skeletonRowCount={data.perPage}
        emptyState={error ? null : (emptyState ?? <ViewersTableEmptyState />)}
        actionBar={
          <ActionBar
            table={table}
            isArchived={isArchived}
            inviteIcon={data.inviteIcon}
            onBulkSendInvitation={handleSendInviteClick}
            onBulkAssignTags={handleBulkAssignTagsClick}
            onBulkArchive={handleBulkArchiveClick}
          />
        }
      >
        <TableToolbar table={table} disabled={isLoading}>
          <ViewersFiltersButton
            dateFilter={lastActivityFilter}
            verifiedFilter={verifiedFilter}
            downloadedFilter={downloadedFilter}
            invitedFilter={invitedFilter}
            internalFilter={internalFilter}
            roomFilter={roomFilter}
            datarooms={data.datarooms}
            onClearAll={data.clearAllFilters}
            disabled={isLoading}
          />
          <TableSortList table={table} align="end" disabled={isLoading} />
        </TableToolbar>
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading contacts…`}
          </span>
        ) : null}
      </DataTable>
      <TableActiveFiltersBar
        items={data.activeFilterItems}
        onClearAll={data.clearAllFilters}
        filtersTooltip={t`Active filters applied to contacts`}
        stackAboveActionBar={
          table.getFilteredSelectedRowModel().rows.length > 0
        }
      />
      {data.archivingViewer && (
        <ArchiveDialog
          isOpen={data.isArchiveOpen}
          onClose={() => {
            data.setArchiveOpen(false);
            data.setArchivingViewer(null);
          }}
          viewer={data.archivingViewer}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          isArchived={isArchived}
          onSuccess={handleArchiveSuccess}
        />
      )}
      {data.bulkArchiveViewerIds && (
        <ArchiveDialog
          isOpen={data.bulkArchiveViewerIds.length > 0}
          onClose={() => {
            data.setBulkArchiveViewerIds(null);
            data.archivedCountRef.current = 0;
          }}
          viewerIds={data.bulkArchiveViewerIds}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          isArchived={isArchived}
          onSuccess={handleArchiveSuccess}
        />
      )}
      <AssignTagsDialogHost
        session={data.assignTagsFlow.session}
        tagOptions={data.assignTagsFlow.tagOptions}
        handleCreateTag={data.assignTagsFlow.handleCreateTag}
        isAssignTagsPending={data.assignTagsFlow.isAssignTagsPending}
        onClose={data.assignTagsFlow.close}
        saveTagIdsMany={data.assignTagsFlow.saveTagIdsMany}
        onAfterSave={async () => {
          await invalidateOrgUrls(`/api/v1/viewers`, organizationSlug);
        }}
        onClearSelection={() => table.resetRowSelection()}
        LimitDialog={data.assignTagsFlow.LimitDialog}
      />
      {data.inviteRecipientEmails ? (
        <LinkInviteDialog
          open={data.inviteRecipientEmails.length > 0}
          onOpenChange={(open) => {
            if (!open) data.setInviteRecipientEmails(null);
          }}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          organizationName={organizationName}
          initialRecipients={data.inviteRecipientEmails}
          onSuccess={() => {
            data.setInviteRecipientEmails(null);
            table.resetRowSelection();
          }}
        />
      ) : null}
      {data.inviteGate.LimitDialog}
    </>
  );
}
