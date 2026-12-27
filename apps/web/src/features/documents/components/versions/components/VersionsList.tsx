"use client";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FileText } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { VersionsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { useResetPageBeyondCount } from "@/features/content";
import type { DocVersion } from "@/features/content/server";
import useDocument from "@/features/documents/hooks/useDocument";
import useDocumentVersions, {
  DEFAULT_VERSIONS_PER_PAGE,
  VERSIONS_PAGE_KEY,
  VERSIONS_PER_PAGE_KEY,
} from "@/features/documents/hooks/useDocumentVersions";
import { docVersionDownloadUrl } from "@/features/documents/shared/delivery/documentPreview.ts";
import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
} from "@/hooks/query/useTableUrlState";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { downloadFile } from "@/lib/utils";
import { voidCallback } from "@/lib/utils/voidCallback";

import { RenameVersionDialog } from "./RenameVersionDialog";
import { RestoreVersionDialog } from "./RestoreVersionDialog";
import { useVersionColumns } from "./useVersionColumns";
import { useVersionRestore } from "./useVersionRestore";

interface VersionsListProps {
  documentId: string;
  organizationSlug: string;
  organizationId: string;
}

export function VersionsList({
  documentId,
  organizationSlug,
  organizationId,
}: VersionsListProps) {
  const { t } = useLingui();
  const searchParams = useSearchParams();
  const auditRoomId = searchParams.get("dataroomId")?.trim() || undefined;

  const { page, setPage } = useTablePageState(VERSIONS_PAGE_KEY);
  const perPage = useTablePerPageState(
    VERSIONS_PER_PAGE_KEY,
    DEFAULT_VERSIONS_PER_PAGE,
  );
  const { sortParam } = useTableSortState("versionsSort", [
    { id: "versionNumber", desc: true },
  ]);

  const {
    versions,
    total,
    pageCount,
    isPending: rawIsPending,
    isFetching,
    error,
    refetch,
  } = useDocumentVersions({
    organizationSlug,
    documentId,
    page,
    perPage,
    sort: sortParam,
  });

  const isPending = Boolean(rawIsPending);
  useResetPageBeyondCount(page, isPending ? page : pageCount, setPage);

  const { document, refetch: refetchDocument } = useDocument({
    organizationSlug,
    organizationId,
    documentId,
  });

  const [renaming, setRenaming] = useState<DocVersion | null>(null);
  const expectedRowVersion = document?.rowVersion ?? null;

  const {
    canRestore,
    restoreGuard,
    restoreUpgradeDialog,
    restoring,
    openRestore,
    closeRestore,
    currentVersionNumber,
    onRestored,
  } = useVersionRestore({
    organizationSlug,
    documentId,
    versions,
    detailPrimaryVersionNumber: document?.versions?.[0]?.versionNumber,
  });

  const handleDownload = useCallback(
    async (versionId: string, fileName?: string | null) => {
      if (!document) {
        toast.error(t`Document not found`);
        return;
      }

      const downloadPromise = downloadFile({
        endpoint: docVersionDownloadUrl(documentId, versionId, auditRoomId),
        filename: fileName || undefined,
        onSuccess: () => t`File downloaded successfully`,
        onError: (error: unknown) => {
          throw error;
        },
      });

      toast.promise(downloadPromise, {
        loading: t`Preparing download`,
        success: t`File downloaded successfully`,
        error: (err: unknown) =>
          err instanceof Error ? err.message : t`Failed to download version`,
      });
    },
    [document, documentId, auditRoomId, t],
  );

  const openRename = useCallback((version: DocVersion) => {
    setRenaming(version);
  }, []);

  const handleRestore = useCallback(
    (version: DocVersion) => restoreGuard(() => openRestore(version)),
    [openRestore, restoreGuard],
  );

  const onRenamed = useCallback(() => {
    toast.success(t`Version renamed`);
    void invalidateOrgUrls(
      `/api/v1/documents/${documentId}/versions`,
      organizationSlug,
    );
    setRenaming(null);
  }, [documentId, organizationSlug, t]);

  const columns = useVersionColumns({
    canRestore,
    onDownload: voidCallback(handleDownload),
    onRename: openRename,
    onRestore: handleRestore,
  });

  const { table } = useDataTable({
    data: versions,
    columns,
    pageCount: Math.max(pageCount, 1),
    // Server-side sorting; filtering stays page-local (versions per doc are few).
    manualFiltering: false,
    shallow: false,
    initialState: {
      pagination: { pageIndex: 0, pageSize: perPage },
      sorting: [{ id: "versionNumber", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: VERSIONS_PAGE_KEY,
      perPage: VERSIONS_PER_PAGE_KEY,
      sort: "versionsSort",
    },
    getRowId: (originalRow) => originalRow.id,
  });

  return (
    <>
      <TableSectionHeader
        icon={FileText}
        title={t`Versions`}
        count={total > 0 ? total : undefined}
        countSkeleton={isPending}
      />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={versions.length > 0}
          fallback={t`Versions could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && versions.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <VersionsTableEmptyState
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
      >
        <TableToolbar table={table} disabled={isPending} />
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading versions…`}
          </span>
        ) : null}
      </DataTable>
      {renaming && (
        <RenameVersionDialog
          isOpen={Boolean(renaming)}
          onClose={() => setRenaming(null)}
          documentId={documentId}
          versionId={renaming.id}
          organizationId={organizationId}
          fileName={renaming.originalFileName ?? ""}
          onSuccess={onRenamed}
        />
      )}
      {restoreUpgradeDialog}
      <RestoreVersionDialog
        isOpen={Boolean(restoring)}
        onClose={closeRestore}
        documentId={documentId}
        organizationId={organizationId}
        version={restoring}
        currentVersionNumber={currentVersionNumber}
        expectedRowVersion={expectedRowVersion}
        onSuccess={onRestored}
        onError={() => void refetchDocument()}
      />
    </>
  );
}
