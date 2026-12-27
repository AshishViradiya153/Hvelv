"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { Download, RotateCcw, Trash2, X } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";

import { isDownloadActive, type DownloadJob } from "./types";

export type DownloadColumnsApi = {
  onFetchUrl: (item: DownloadJob) => void;
  isBusy: (item: DownloadJob) => boolean;
};

export function useSharedDownloadColumns(
  api: DownloadColumnsApi,
): ColumnDef<DownloadJob>[] {
  const { t } = useLingui();

  return useMemo<ColumnDef<DownloadJob>[]>(
    () => [
      {
        id: "export",
        accessorFn: (row) => row.fileName ?? t`Export`,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Export`} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          const busy = api.isBusy(item);
          return (
            <div className="flex items-center gap-1">
              <p className="text-foreground min-w-0 flex-1 text-sm font-medium">
                <ScrollText>{item.fileName ?? t`Export`}</ScrollText>
              </p>
              {item.status === "COMPLETED" ? (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t`Download`}
                        className="h-7 w-7 shrink-0"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          api.onFetchUrl(item);
                        }}
                        icon={<Download className="h-3.5 w-3.5" aria-hidden />}
                      />
                    </TooltipTrigger>
                    <TooltipContent>{t`Download`}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : null}
            </div>
          );
        },
        enableSorting: false,
      },
      {
        id: "status",
        accessorFn: (row) => row.status,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => <DownloadStatusBadge item={row.original} />,
        enableSorting: false,
      },
      {
        id: "files",
        accessorFn: (row) => row.fileCount ?? -1,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Files`} />
        ),
        cell: ({ row }) => (
          <DownloadFileCountCell count={row.original.fileCount} />
        ),
        enableSorting: false,
      },
      {
        id: "expires",
        accessorFn: (row) => row.accessExpiresAt,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Expires`} />
        ),
        cell: ({ row }) => <DownloadExpiryCell item={row.original} />,
        enableSorting: false,
      },
      {
        id: "created",
        accessorFn: (row) => row.createdAt,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Created`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.createdAt}
            relative
            className="text-muted-foreground text-sm"
          />
        ),
        enableSorting: false,
      },
    ],
    [api, t],
  );
}

export function DownloadStatusBadge({ item }: { item: DownloadJob }) {
  const { t } = useLingui();
  const { status } = item;
  const roundedPct =
    typeof item.progressPct === "number" ? Math.round(item.progressPct) : null;
  const isPreparing =
    status === "QUEUED" || status === "RUNNING" || status === "CANCELLING";

  if (isPreparing) {
    const progressValue =
      status === "QUEUED"
        ? null
        : status === "RUNNING"
          ? (roundedPct ?? null)
          : null;
    return (
      <span className="inline-flex items-center gap-2">
        <CircularProgressCombined
          value={progressValue}
          size={28}
          thickness={3}
        />
        <Badge variant="secondary">
          {status === "CANCELLING"
            ? t`Cancelling`
            : roundedPct != null && status === "RUNNING"
              ? t`Preparing ${roundedPct}%`
              : t`Preparing`}
        </Badge>
      </span>
    );
  }
  if (status === "COMPLETED")
    return <Badge variant="default">{t`Ready`}</Badge>;
  if (status === "FAILED")
    return <Badge variant="destructive">{t`Failed`}</Badge>;
  if (status === "EXPIRED")
    return <Badge variant="outline">{t`Expired`}</Badge>;
  if (status === "REVOKED")
    return <Badge variant="outline">{t`Revoked`}</Badge>;
  return <Badge variant="outline">{t`Cancelled`}</Badge>;
}

// One shared minute ticker for every countdown on the page instead of one
// interval per row.
const tickerListeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | null = null;
let tickerNow = Date.now();

function subscribeTicker(listener: () => void): () => void {
  tickerListeners.add(listener);
  if (ticker === null) {
    tickerNow = Date.now();
    ticker = setInterval(() => {
      tickerNow = Date.now();
      for (const notify of tickerListeners) notify();
    }, 60_000);
  }
  return () => {
    tickerListeners.delete(listener);
    if (tickerListeners.size === 0 && ticker !== null) {
      clearInterval(ticker);
      ticker = null;
    }
  };
}

function tickerSnapshot(): number {
  return tickerNow;
}

function useMinuteTick(): number {
  return useSyncExternalStore(subscribeTicker, tickerSnapshot, tickerSnapshot);
}

function useExpiryText(iso: string): string {
  const { t } = useLingui();
  // Polling stops once jobs are terminal; keep the countdown honest anyway.
  useMinuteTick();
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return t`expired`;
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return t`expires soon`;
  if (h < 24) return t`expires in ${h}h`;
  if (h < 48) return t`expires in 1 day`;
  const days = Math.floor(h / 24);
  return t`expires in ${days} days`;
}

export function DownloadExpiryCell({ item }: { item: DownloadJob }) {
  const text = useExpiryText(item.accessExpiresAt);
  if (item.status !== "COMPLETED") return <span>-</span>;
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span>{text}</span>
      <FormattedDateTime
        date={item.accessExpiresAt}
        className="text-muted-foreground text-xs"
      />
    </span>
  );
}

export function DownloadFileCountCell({ count }: { count: number | null }) {
  const { t } = useLingui();
  if (count == null) return <span>-</span>;
  if (count === 1) return <span>{t`1 file`}</span>;
  return <span>{t`${count} files`}</span>;
}

/** Per-row busy set: a single slot lets a second row's action re-enable the
 *  first row's buttons mid-flight. */
export function useBusyIds() {
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const markBusy = useCallback((id: string) => {
    setBusyIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const clearBusy = useCallback((id: string) => {
    setBusyIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);
  return { busyIds, markBusy, clearBusy };
}

export interface DownloadsTableApi extends DownloadColumnsApi {
  onAction: (
    item: DownloadJob,
    action: string,
    body?: Record<string, unknown>,
  ) => void;
  onDelete: (item: DownloadJob) => void;
}

function ActionsCell({
  item,
  api,
}: {
  item: DownloadJob;
  api: DownloadsTableApi;
}) {
  const { t } = useLingui();
  const busy = api.isBusy(item);

  const menuOptions = useMemo(() => {
    const options: Parameters<typeof DropdownSelect>[0]["options"] = [];
    if (item.isOwner && item.status === "COMPLETED") {
      options.push({ value: "extend", label: t`Extend expiry (3 days)` });
    }
    if (
      item.isOwner &&
      (item.status === "COMPLETED" || isDownloadActive(item))
    ) {
      options.push({ value: "revoke", label: t`Revoke export` });
    }
    // Recreate is the icon button below; no duplicate menu entry.
    return options;
  }, [item, t]);

  const handleMenu = (value: string | null) => {
    if (!value) return;
    api.onAction(item, value);
  };

  const recreatable =
    item.status === "FAILED" ||
    item.status === "EXPIRED" ||
    item.status === "CANCELLED" ||
    item.status === "REVOKED";

  return (
    <div className="flex w-full items-center justify-end gap-0.5">
      {isDownloadActive(item) && item.isOwner ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t`Cancel export`}
                className="h-8 w-8 shrink-0"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  api.onAction(item, "cancel");
                }}
                icon={<X className="h-4 w-4" aria-hidden />}
              />
            </TooltipTrigger>
            <TooltipContent>{t`Cancel export`}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : null}
      {recreatable && item.isOwner ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t`Recreate export`}
                className="h-8 w-8 shrink-0"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  api.onAction(item, "retry");
                }}
                icon={<RotateCcw className="h-4 w-4" aria-hidden />}
              />
            </TooltipTrigger>
            <TooltipContent>{t`Recreate export`}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : null}
      {menuOptions.length > 0 ? (
        <RowActionsMenu options={menuOptions} onAction={handleMenu} />
      ) : null}
      {item.isOwner && !isDownloadActive(item) ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost-destructive-subtle"
                size="icon"
                aria-label={t`Delete`}
                className="h-8 w-8 shrink-0"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  api.onDelete(item);
                }}
                icon={<Trash2 className="h-4 w-4" aria-hidden />}
              />
            </TooltipTrigger>
            <TooltipContent>{t`Delete`}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : null}
    </div>
  );
}

export function useDownloadsTableColumns(
  api: DownloadsTableApi,
): ColumnDef<DownloadJob>[] {
  const { t } = useLingui();
  const shared = useSharedDownloadColumns(api);

  return useMemo<ColumnDef<DownloadJob>[]>(
    () => [
      createSelectColumn<DownloadJob>({
        labels: { all: t`Select all`, row: t`Select row` },
        size: 40,
        isolatePointer: true,
        // The server refuses active or non-owned rows; don't offer them.
        canSelect: (row) => row.isOwner === !isDownloadActive(row),
      }),
      ...shared,
      {
        id: "actions",
        meta: { align: "right" },
        header: () => null,
        cell: ({ row }) => <ActionsCell item={row.original} api={api} />,
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [api, shared, t],
  );
}
