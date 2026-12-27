"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { createParser } from "nuqs";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  File,
  ListTodo,
  RefreshCw,
  Upload,
  WifiOff,
} from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import {
  countsTowardProgress,
  firmClosed,
  isDueDateElapsed,
  requestStatusLabel,
  uploadNodeIdOf,
  viewerActionsOpen,
  viewerFulfilled,
  viewerUploadOpen,
  type ChecklistEntry,
} from "@/features/datarooms";
import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import type { ViewerUploadsEngine } from "@/features/viewer/components/app/panels/ViewerUploads/useViewerUploadsEngine";
import { ViewerUploadChrome } from "@/features/viewer/components/app/panels/ViewerUploads/ViewerUploadChrome";

import { useTaskActions } from "./useTaskActions";
import { useViewerChecklistQuery } from "./useViewerChecklistQuery";

const allRowsPageParser = createParser({
  parse: () => 1,
  serialize: () => "1",
}).withDefault(1);
const allRowsPerPageParser = createParser({
  parse: () => 100,
  serialize: () => "100",
}).withDefault(100);

type ViewerTasksSurfaceProps = {
  engine: ViewerUploadsEngine;
  linkId: string;
  description?: string | null | undefined;
  className?: string | undefined;
};

type TaskSection = {
  key: string;
  sectionId: string | null;
  title: string;
  items: ChecklistEntry[];
};

type TaskRowActions = {
  linkId: string;
  busyId: string | null;
  onUpload: (task: ChecklistEntry) => void;
  onOpenLink: (task: ChecklistEntry) => void;
  onDownload: (task: ChecklistEntry) => void;
};

function ProgressLabel({ done, total }: { done: number; total: number }) {
  const { t } = useLingui();
  if (total <= 0) {
    return (
      <p className="text-muted-foreground text-xs">
        <Trans>No required uploads</Trans>
      </p>
    );
  }
  return (
    <p className="text-muted-foreground text-xs">
      {t`${done} of ${total} required`}
    </p>
  );
}

function groupSections(
  tasks: ChecklistEntry[],
  generalTitle: string,
): TaskSection[] {
  const map = new Map<string, TaskSection>();
  const order: string[] = [];

  for (const task of tasks) {
    const sectionId = task.sectionId;
    const key = sectionId ?? "__general__";
    let section = map.get(key);
    if (!section) {
      const name = task.sectionName?.trim();
      section = {
        key,
        sectionId,
        title: name || generalTitle,
        items: [],
      };
      map.set(key, section);
      order.push(key);
    } else if (section.title === generalTitle && task.sectionName?.trim()) {
      section.title = task.sectionName.trim();
    }
    section.items.push(task);
  }

  return order.flatMap((key) => {
    const section = map.get(key);
    return section ? [section] : [];
  });
}

function useViewerTaskColumns(
  actions: TaskRowActions,
): ColumnDef<ChecklistEntry>[] {
  const { t, i18n } = useLingui();
  const translate = React.useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );

  return React.useMemo<ColumnDef<ChecklistEntry>[]>(
    () => [
      {
        id: "complete",
        size: 44,
        minSize: 44,
        maxSize: 44,
        meta: { align: "center" },
        header: () => <span className="sr-only">{t`Complete`}</span>,
        cell: ({ row }) => {
          const isComplete = row.original.status === "COMPLETE";
          return (
            <Checkbox
              checked={isComplete}
              disabled
              aria-hidden
              tabIndex={-1}
              className="pointer-events-none"
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "title",
        accessorKey: "title",
        size: 280,
        minSize: 180,
        maxSize: 520,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Task`} />
        ),
        cell: ({ row }) => {
          const task = row.original;
          const isComplete = task.status === "COMPLETE";
          const isUpload = task.action.type === "FILE_UPLOAD";
          const closed = isUpload && firmClosed(task.requestStatus);
          const delivered = viewerFulfilled(task);
          const latest = task.latestSubmission;
          const rejected = latest?.status === "REJECTED";
          const rejectionReason = rejected
            ? latest.rejectionReason?.trim() || null
            : null;
          const pastDue = isDueDateElapsed(task.dueAt);
          const uploadedName = latest?.documentName?.trim() || null;
          const hasUpload = Boolean(latest);

          return (
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p
                  className={cn(
                    "text-sm leading-snug font-medium wrap-break-word whitespace-normal",
                    (isComplete || closed) &&
                      "text-muted-foreground line-through",
                  )}
                >
                  {task.title}
                </p>
                {isUpload &&
                !closed &&
                !delivered &&
                countsTowardProgress(task.requestStatus) ? (
                  <Badge variant="outline" size="xs" className="w-fit">
                    {t`Required`}
                  </Badge>
                ) : null}
              </div>
              {task.description ? (
                <p className="text-muted-foreground text-xs wrap-break-word whitespace-normal">
                  {task.description}
                </p>
              ) : null}
              {isUpload && hasUpload ? (
                <div className="flex min-w-0 items-start gap-1.5">
                  <File className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                  <p className="text-muted-foreground min-w-0 text-xs wrap-break-word whitespace-normal">
                    <span className="text-foreground font-medium">
                      {uploadedName ?? t`Untitled file`}
                    </span>
                    <span>
                      {" "}
                      ·{" "}
                      {latest?.status === "APPROVED"
                        ? t`Approved`
                        : latest?.status === "REJECTED"
                          ? t`Rejected`
                          : latest?.status === "SUPERSEDED"
                            ? t`Replaced`
                            : t`Pending review`}
                    </span>
                  </p>
                </div>
              ) : null}
              {task.action.type === "FILE_DOWNLOAD" ? (
                <p className="text-muted-foreground text-xs">
                  {task.action.documentName}
                </p>
              ) : null}
              {rejected ? (
                <p className="text-destructive text-xs">
                  {rejectionReason
                    ? t`Rejected: ${rejectionReason}`
                    : t`Rejected. Upload a new file`}
                </p>
              ) : null}
              {pastDue && !firmClosed(task.requestStatus) ? (
                <p className="text-destructive text-xs">
                  <Trans>Past due. Actions are closed.</Trans>
                </p>
              ) : null}
            </div>
          );
        },
        enableSorting: true,
        meta: {
          label: t`Task`,
          cellClassName: "whitespace-normal",
        },
      },
      {
        id: "status",
        accessorKey: "requestStatus",
        size: 130,
        minSize: 110,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => {
          const task = row.original;
          const isUpload = task.action.type === "FILE_UPLOAD";
          const closed = firmClosed(task.requestStatus);
          if (!isUpload && !closed) {
            return (
              <span className="text-muted-foreground text-sm" aria-hidden />
            );
          }
          const status = task.requestStatus;
          return (
            <Badge
              variant="secondary"
              className={cn(
                "font-normal",
                status === "REQUESTED"
                  ? "bg-info/10 text-info"
                  : status === "SUBMITTED" || status === "UNDER_REVIEW"
                    ? "bg-warning/10 text-warning"
                    : status === "APPROVED"
                      ? "bg-success/10 text-success"
                      : "bg-muted text-muted-foreground",
              )}
            >
              {requestStatusLabel(status, translate)}
            </Badge>
          );
        },
        enableSorting: true,
        meta: { label: t`Status` },
      },
      {
        id: "startAt",
        accessorKey: "startAt",
        size: 140,
        minSize: 120,
        maxSize: 180,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Start date`} />
          </div>
        ),
        cell: ({ row }) => {
          const startAt = row.original.startAt;
          if (!startAt) {
            return (
              <div className="text-muted-foreground flex w-full justify-center text-sm">
                -
              </div>
            );
          }
          return (
            <div className="flex w-full justify-center">
              <FormattedDateTime
                date={startAt}
                showTimeZoneAbbreviation={false}
                className="text-sm"
              />
            </div>
          );
        },
        enableSorting: true,
        meta: { label: t`Start date` },
      },
      {
        id: "dueAt",
        accessorKey: "dueAt",
        size: 140,
        minSize: 120,
        maxSize: 180,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Due date`} />
          </div>
        ),
        cell: ({ row }) => {
          const task = row.original;
          const dueAt = task.dueAt;
          if (!dueAt) {
            return (
              <div className="text-muted-foreground flex w-full justify-center text-sm">
                -
              </div>
            );
          }
          const overdue =
            isDueDateElapsed(dueAt) && !firmClosed(task.requestStatus);
          return (
            <div className="flex w-full justify-center">
              <FormattedDateTime
                date={dueAt}
                showTimeZoneAbbreviation={false}
                className={cn(
                  "text-sm",
                  overdue ? "text-destructive font-medium" : undefined,
                )}
              />
            </div>
          );
        },
        enableSorting: true,
        meta: { label: t`Due date` },
      },
      {
        id: "action",
        size: 140,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <div className="flex w-full justify-end">
            <TableColumnHeader column={column} label={t`Action`} />
          </div>
        ),
        cell: ({ row }) => {
          const task = row.original;
          const canAct = viewerActionsOpen({
            requestStatus: task.requestStatus,
            dueAt: task.dueAt,
          });
          const busy = actions.busyId === task.id;
          const latest = task.latestSubmission;
          // w-full required: TableCell wraps in flex items-center (start).
          const wrap = (node: React.ReactNode) => (
            <div className="flex w-full justify-end">{node}</div>
          );
          const btnClass =
            "h-7 max-w-44 shrink truncate text-xs has-[>svg]:px-2";

          if (task.action.type === "FILE_UPLOAD") {
            const canUpload = viewerUploadOpen({
              requestStatus: task.requestStatus,
              dueAt: task.dueAt,
              latestSubmissionStatus: latest?.status,
            });
            const disabledTooltip = canUpload
              ? undefined
              : firmClosed(task.requestStatus)
                ? t`This request is complete.`
                : isDueDateElapsed(task.dueAt)
                  ? t`This task is past its due date.`
                  : latest?.status === "APPROVED"
                    ? t`This file was already approved.`
                    : latest?.status === "PENDING_REVIEW"
                      ? t`Your file is awaiting review.`
                      : t`Uploads are closed for this task.`;
            const label =
              latest?.status === "REJECTED" ? (
                <Trans>Upload again</Trans>
              ) : latest?.status === "PENDING_REVIEW" ||
                latest?.status === "APPROVED" ? (
                <Trans>Uploaded</Trans>
              ) : (
                <Trans>Upload</Trans>
              );
            return wrap(
              <Button
                type="button"
                size="sm"
                className={btnClass}
                disabled={!canUpload}
                disabledTooltip={disabledTooltip}
                onClick={() => actions.onUpload(task)}
                icon={<Upload className="h-4 w-4" />}
                text={label}
              />,
            );
          }

          if (task.action.type === "LINK") {
            return wrap(
              <Button
                type="button"
                size="sm"
                className={btnClass}
                loading={busy}
                disabled={!canAct}
                disabledTooltip={
                  canAct
                    ? undefined
                    : firmClosed(task.requestStatus)
                      ? t`This request is complete.`
                      : t`This task is past its due date.`
                }
                onClick={() => actions.onOpenLink(task)}
                icon={<ExternalLink className="h-4 w-4" />}
                text={task.action.linkName || <Trans>Open</Trans>}
              />,
            );
          }

          if (task.action.type === "FILE_DOWNLOAD") {
            return wrap(
              <Button
                type="button"
                size="sm"
                className={btnClass}
                loading={busy}
                disabled={!canAct}
                disabledTooltip={
                  canAct
                    ? undefined
                    : firmClosed(task.requestStatus)
                      ? t`This request is complete.`
                      : t`This task is past its due date.`
                }
                onClick={() => actions.onDownload(task)}
                icon={<Download className="h-4 w-4" />}
                text={<Trans>Download</Trans>}
              />,
            );
          }

          return wrap(null);
        },
        enableSorting: false,
        meta: { label: t`Action` },
      },
    ],
    [actions, t, translate],
  );
}

export function ViewerTasksSurface({
  engine,
  linkId,
  description = null,
  className,
}: ViewerTasksSurfaceProps) {
  const { t } = useLingui();
  const session = useOptionalViewerSession();
  const viewerId = session?.viewerId ?? null;
  const {
    busyId,
    openLink,
    downloadAction: downloadFileAction,
  } = useTaskActions(linkId);

  const query = useViewerChecklistQuery({
    linkId,
    viewerId,
    enabled: true,
  });

  const postUploadSignal = engine.postUploadSignal;
  const refetch = query.refetch;
  const signalRef = React.useRef(postUploadSignal);
  React.useEffect(() => {
    if (signalRef.current === postUploadSignal) return;
    signalRef.current = postUploadSignal;
    void refetch();
  }, [postUploadSignal, refetch]);

  const checklist = query.data ?? null;
  const tasks = React.useMemo(() => checklist?.items ?? [], [checklist]);
  const requiredTotal = checklist?.requiredTotal ?? 0;
  const requiredDone = checklist?.requiredDone ?? 0;
  const sections = React.useMemo(
    () => groupSections(tasks, t`General`),
    [tasks, t],
  );

  const trimmedDescription = description?.trim() || null;

  const showSkeleton = query.isFetching && !checklist;
  const showError = query.isError && !checklist;
  const showEmpty = !showSkeleton && !showError && tasks.length === 0;
  const refreshing = query.isFetching && !query.isPending;
  const displaySections = React.useMemo(
    () =>
      showSkeleton
        ? [
            {
              key: "__loading__",
              sectionId: null,
              title: t`General`,
              items: [] as ChecklistEntry[],
            },
          ]
        : sections,
    [showSkeleton, sections, t],
  );

  const rowActions = React.useMemo<TaskRowActions>(
    () => ({
      linkId,
      busyId,
      onUpload: (task) =>
        engine.openChecklistUpload(
          task.id,
          uploadNodeIdOf(task.action),
          task.title,
        ),
      onOpenLink: (task) => void openLink(task),
      onDownload: (task) => void downloadFileAction(task),
    }),
    [linkId, busyId, engine, openLink, downloadFileAction],
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-4", className)}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-foreground flex items-center gap-2 text-sm font-medium">
            <ListTodo
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden
            />
            <Trans>Tasks</Trans>
            <span className="text-muted-foreground font-normal">
              ({tasks.length})
            </span>
          </h2>
          <div className="mt-2 min-w-0">
            {trimmedDescription ? (
              <p className="text-foreground max-w-prose text-sm text-balance">
                {trimmedDescription}
              </p>
            ) : (
              <p className="text-muted-foreground text-xs">
                <Trans>Complete each task the host shared.</Trans>
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ProgressLabel done={requiredDone} total={requiredTotal} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            loading={refreshing}
            onClick={() => void query.refetch()}
            icon={<RefreshCw className="h-4 w-4" />}
            tooltip={t`Refresh`}
          />
        </div>
      </div>

      {showError ? (
        <EmptyStateCard
          icon={WifiOff}
          title={<Trans>Could not load tasks</Trans>}
          description={<Trans>Check your connection and retry.</Trans>}
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => void query.refetch()}
            text={t`Retry`}
          />
        </EmptyStateCard>
      ) : showEmpty ? (
        <EmptyStateCard
          icon={ListTodo}
          title={<Trans>No tasks yet</Trans>}
          description={
            <Trans>The host has not shared any tasks on this link yet.</Trans>
          }
        />
      ) : (
        <div className={cn("flex flex-col gap-6", refreshing && "opacity-70")}>
          {displaySections.map((section) => (
            <ViewerTaskSection
              key={section.key}
              sectionKey={section.key}
              title={section.title}
              items={section.items}
              actions={rowActions}
              isLoading={showSkeleton}
            />
          ))}
        </div>
      )}

      <ViewerUploadChrome
        engine={engine}
        showDragOverlay={false}
        shortcutEnabled={false}
      />
    </div>
  );
}

function ViewerTaskSection({
  sectionKey,
  title,
  items,
  actions,
  isLoading = false,
}: {
  sectionKey: string;
  title: string;
  items: ChecklistEntry[];
  actions: TaskRowActions;
  isLoading?: boolean | undefined;
}) {
  const { t } = useLingui();
  const [open, setOpen] = React.useState(true);
  const collapseLabel = open ? t`Collapse section` : t`Expand section`;
  const columns = useViewerTaskColumns(actions);

  const { table } = useDataTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    pageCount: 1,
    shallow: true,
    manualSorting: false,
    pageParser: allRowsPageParser,
    perPageParser: allRowsPerPageParser,
    queryKeys: {
      sort: `viewerTasksSort_${sectionKey}`,
    },
    initialState: {
      pagination: { pageIndex: 0, pageSize: 100 },
      sorting: [],
      columnPinning: { start: ["complete"], end: ["action"] },
    },
  });

  return (
    <section className="flex min-h-0 w-full flex-col gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <Hitbox size="sm" radius="full">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex size-7 items-center justify-center rounded-full transition-colors"
            aria-expanded={open}
            aria-label={collapseLabel}
          >
            {open ? (
              <ChevronDown className="size-3.5" aria-hidden />
            ) : (
              <ChevronRight className="size-3.5" aria-hidden />
            )}
          </button>
        </Hitbox>
        <h3 className="text-foreground min-w-0 text-sm font-medium">
          {title}
          <span className="text-muted-foreground font-normal">
            {" "}
            ({items.length})
          </span>
        </h3>
      </div>

      {open ? (
        <DataTable
          table={table}
          getRowId={(row) => row.id}
          hidePagination
          aria-busy={isLoading || undefined}
          isLoading={isLoading}
          skeletonRowCount={3}
        >
          {isLoading ? (
            <span role="status" className="sr-only">
              {t`Loading tasks…`}
            </span>
          ) : null}
        </DataTable>
      ) : null}
    </section>
  );
}
