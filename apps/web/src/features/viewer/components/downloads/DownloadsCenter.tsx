"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { AlertCircle, Download, Trash2 } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { PermanentDeleteDialog } from "@/components/common/PermanentDeleteDialog";
import { ContentCard } from "@/features/content";
import { orgFetch } from "@/lib/fetcher";

import {
  downloadActionOutcome,
  downloadJobPath,
  mintAndTriggerDownload,
  readDownloadError,
  readDownloadStatus,
} from "./downloadClient";
import { DownloadEmptyContent, DownloadEmptyState } from "./DownloadEmptyState";
import { useDownloadJobs, useDownloads } from "./DownloadProvider";
import {
  useBusyIds,
  useDownloadsTableColumns,
  type DownloadsTableApi,
} from "./downloadTableColumns";
import type { DownloadJob } from "./types";

export function DownloadsCenter({
  dataroomId,
  onBack,
  source = "org",
}: {
  dataroomId?: string | null | undefined;
  onBack?: (() => void) | undefined;
  source?: "org" | "personal" | undefined;
}) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const allDownloads = useDownloads();
  const { openDock, refresh: refreshShared } = allDownloads;
  // Ready/failed emails and in-app notices link here with `?job=`; open the
  // dock on it once, then drop the param so a reload does not replay it.
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const jobParam = searchParams.get("job");
  const handledJobRef = useRef<string | null>(null);
  useEffect(() => {
    if (!jobParam || handledJobRef.current === jobParam) return;
    handledJobRef.current = jobParam;
    openDock(jobParam);
    void refreshShared();
    const next = new URLSearchParams(searchParams);
    next.delete("job");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [jobParam, openDock, refreshShared, pathname, router, searchParams]);
  // Personal rows are queried with `space=personal` (own rows, personal
  // permission) instead of filtering the merged, permission-gated listing.
  const jobs = useDownloadJobs(
    dataroomId
      ? { dataroomId }
      : { space: source === "personal" ? "personal" : "org" },
  );
  const items = jobs.downloads;
  const isLoading = jobs.isLoading;
  const loadError = jobs.error;
  const refreshJobs = jobs.refresh;
  const refresh = useCallback(async () => {
    // The dock and nav badges share the merged listing; refresh both, but a
    // listing the caller cannot read must not fail an action that succeeded.
    await Promise.allSettled([refreshJobs(), refreshShared()]);
  }, [refreshJobs, refreshShared]);
  const { busyIds, markBusy, clearBusy } = useBusyIds();
  // One idempotency key per (item, action) intent: retries after an
  // ambiguous failure reuse it (server dedupes); success rotates it.
  const intentKeysRef = useRef(new Map<string, string>());
  const intentKey = useCallback((intent: string): string => {
    let key = intentKeysRef.current.get(intent);
    if (!key) {
      key = crypto.randomUUID();
      intentKeysRef.current.set(intent, key);
    }
    return key;
  }, []);
  const clearIntentKey = useCallback((intent: string) => {
    intentKeysRef.current.delete(intent);
  }, []);
  const [deleteTargets, setDeleteTargets] = useState<DownloadJob[] | null>(
    null,
  );
  const deleteTargetsRef = useRef<DownloadJob[] | null>(null);
  useEffect(() => {
    deleteTargetsRef.current = deleteTargets;
  }, [deleteTargets]);

  const post = useCallback(
    async (
      item: DownloadJob,
      action: string,
      body?: Record<string, unknown>,
    ) => {
      markBusy(item.id);
      const intent = `${item.id}:${action}`;
      try {
        const res = await orgFetch(downloadJobPath(item, action), {
          method: "POST",
          headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            "Idempotency-Key": intentKey(intent),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        if (!res.ok)
          throw new Error(
            await readDownloadError(res, t`Action failed`, translate),
          );
        clearIntentKey(intent);
        if (action === "cancel" || action === "revoke") {
          const outcome = downloadActionOutcome({
            action,
            status: await readDownloadStatus(res),
            translate,
          });
          if (outcome.tone === "success") toast.success(outcome.message);
          else toast.info(outcome.message);
        } else if (action === "extend") toast.success(t`Expiry extended`);
        else if (action === "retry") toast.success(t`Export restarted`);
        await refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t`Action failed`);
      } finally {
        clearBusy(item.id);
      }
    },
    [clearBusy, clearIntentKey, intentKey, markBusy, refresh, t, translate],
  );

  const fetchUrl = useCallback(
    async (item: DownloadJob) => {
      markBusy(item.id);
      try {
        await mintAndTriggerDownload({
          mint: async () => {
            const res = await orgFetch(downloadJobPath(item, "url"));
            if (!res.ok)
              throw new Error(
                await readDownloadError(
                  res,
                  t`Download unavailable`,
                  translate,
                ),
              );
            const body: unknown = await res.json();
            const dataField =
              typeof body === "object" && body !== null && "data" in body
                ? body.data
                : undefined;
            const url =
              typeof dataField === "object" &&
              dataField !== null &&
              "url" in dataField &&
              typeof dataField.url === "string"
                ? dataField.url
                : undefined;
            const fileName =
              typeof dataField === "object" &&
              dataField !== null &&
              "fileName" in dataField &&
              typeof dataField.fileName === "string"
                ? dataField.fileName
                : undefined;
            if (!url || !fileName) throw new Error(t`Download unavailable`);
            return { url, fileName };
          },
          fallbackName: item.fileName ?? "download.zip",
        });
        await refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t`Download failed`);
      } finally {
        clearBusy(item.id);
      }
    },
    [clearBusy, markBusy, refresh, t, translate],
  );

  const requestDelete = useCallback((targets: DownloadJob[]) => {
    if (targets.length === 0) return;
    setDeleteTargets(targets);
  }, []);

  const api = useMemo<DownloadsTableApi>(
    () => ({
      onFetchUrl: (item) => void fetchUrl(item),
      onAction: (item, action, body) => void post(item, action, body),
      onDelete: (item) => requestDelete([item]),
      isBusy: (item) => busyIds.has(item.id),
    }),
    [fetchUrl, post, requestDelete, busyIds],
  );

  const columns = useDownloadsTableColumns(api);

  const { table } = useDataTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    pageCount: 1,
    shallow: true,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 50 },
      sorting: [],
    },
  });

  const tableRef = useRef(table);
  useEffect(() => {
    tableRef.current = table;
  }, [table]);
  const requestBulkDelete = useCallback(() => {
    const selected = tableRef.current
      .getFilteredSelectedRowModel()
      .rows.map((r) => r.original);
    requestDelete(selected);
  }, [requestDelete]);

  const confirmDelete = useCallback(async (): Promise<{
    success: boolean;
    error?: string | undefined;
  }> => {
    const targets = deleteTargetsRef.current;
    if (!targets || targets.length === 0) {
      return { success: false, error: t`Nothing selected` };
    }
    const ids = targets.map((item) => item.id);
    const [firstId] = ids;
    const busyTarget = ids.length === 1 && firstId ? firstId : "__bulk__";
    const bulkIntent =
      ids.length > 1 ? `bulk-delete:${[...ids].sort().join(",")}` : null;
    const allPersonal = targets.every((item) => item.isPersonal);
    markBusy(busyTarget);
    try {
      if (ids.length === 1) {
        const res = await orgFetch(
          downloadJobPath({
            id: ids[0] ?? "",
            isPersonal: targets[0]?.isPersonal,
          }),
          { method: "DELETE" },
        );
        if (!res.ok)
          throw new Error(
            await readDownloadError(res, t`Delete failed`, translate),
          );
        toast.success(t`Export deleted`);
      } else {
        const res = await orgFetch(
          `/api/internal/downloads/bulk-delete${allPersonal ? "?space=personal" : ""}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": bulkIntent
                ? intentKey(bulkIntent)
                : crypto.randomUUID(),
            },
            body: JSON.stringify({ ids }),
          },
        );
        if (!res.ok)
          throw new Error(
            await readDownloadError(res, t`Delete failed`, translate),
          );
        if (bulkIntent) clearIntentKey(bulkIntent);
        // Report what the server actually deleted, not what was selected.
        const payload = (await res.json().catch(() => null)) as {
          data?: { deletedIds?: unknown; failedIds?: unknown } | undefined;
        } | null;
        const deleted = Array.isArray(payload?.data?.deletedIds)
          ? payload.data.deletedIds.length
          : ids.length;
        const failed = Array.isArray(payload?.data?.failedIds)
          ? payload.data.failedIds.length
          : 0;
        toast.success(t`${deleted} exports deleted`);
        if (failed > 0) {
          // Keep the selection: it is the retry set for the rows still there.
          toast.warning(
            t`${failed} exports could not be deleted. Please retry.`,
          );
        } else {
          tableRef.current.toggleAllRowsSelected(false);
        }
      }
      await refresh();
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : t`Delete failed`,
      };
    } finally {
      clearBusy(busyTarget);
    }
  }, [clearBusy, clearIntentKey, intentKey, markBusy, refresh, t, translate]);

  const busyBulk = busyIds.has("__bulk__");

  const deleteDialogItems = useMemo(
    () => ({
      exports: (deleteTargets ?? []).map((item) => ({
        id: item.id,
        name: item.fileName ?? "download.zip",
      })),
    }),
    [deleteTargets],
  );

  if (!isLoading && items.length === 0) {
    if (loadError) {
      return (
        <EmptyStateCard
          icon={AlertCircle}
          title={t`Something went wrong`}
          description={loadError.message}
        >
          <Button
            variant="outline"
            onClick={() => void refresh()}
            text={t`Try again`}
          />
        </EmptyStateCard>
      );
    }
    return <DownloadEmptyState />;
  }

  return (
    <ContentCard>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <TableSectionHeader
              icon={Download}
              title={t`Downloads`}
              count={items.length}
              countSkeleton={isLoading && items.length === 0}
              className="mb-0"
            />
          </div>
          {onBack ? (
            <Button
              size="sm"
              variant="secondary"
              text={t`Back to files`}
              onClick={onBack}
            />
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            text={t`Refresh`}
            disabled={isLoading}
            onClick={() => void refresh()}
          />
        </div>
        {loadError && items.length > 0 ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 px-1"
          >
            <p className="text-destructive text-sm">{loadError.message}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void refresh()}
              text={t`Try again`}
            />
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-hidden">
          <DataTable
            table={table}
            getRowId={(row) => row.id}
            hidePagination
            isLoading={isLoading && items.length === 0}
            skeletonRowCount={4}
            actionBar={
              <TableActionBar table={table}>
                <TableActionBarSelection table={table} />
                <TableActionBarAction
                  variant="outline-destructive"
                  size="icon"
                  tooltip={t`Delete selected`}
                  onClick={() => requestBulkDelete()}
                  disabled={busyBulk}
                  icon={<Trash2 className="h-4 w-4" />}
                />
              </TableActionBar>
            }
            emptyState={<DownloadEmptyContent />}
          >
            {isLoading && items.length === 0 ? (
              <span role="status" className="sr-only">
                {t`Loading downloads…`}
              </span>
            ) : null}
          </DataTable>
        </div>
        {jobs.hasMore ? (
          <div className="flex shrink-0 justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void jobs.loadMore()}
              disabled={jobs.isFetchingMore}
              text={jobs.isFetchingMore ? t`Loading…` : t`Load more`}
            />
          </div>
        ) : null}
      </div>
      <PermanentDeleteDialog
        isOpen={deleteTargets !== null}
        onClose={() => setDeleteTargets(null)}
        onConfirm={confirmDelete}
        items={deleteDialogItems}
        onSuccess={() => setDeleteTargets(null)}
        isDataroom={!!dataroomId}
      />
    </ContentCard>
  );
}
