"use client";

import * as React from "react";
import { useCallback, useMemo } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { translateOptions } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { BadgeDropdown } from "@hvelv/ui/components/badgeDropdown";
import { Button } from "@hvelv/ui/components/button";
import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Lock, MessageSquare, Trash2 } from "@hvelv/ui/components/icons";
import { LinkifyText } from "@hvelv/ui/components/linkifyText";
import { Switch } from "@hvelv/ui/components/switch";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { QATableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewerCell } from "@/features/analytics";
import type { RoomQuestion } from "@/features/content/server";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { useMemberOptions } from "@/features/organization";
import { deleteQuestions } from "@/lib/actions/deleteQuestion";

import { AssignedToSelector } from "./AssignedToSelector";
import { DeleteQuestionDialogs } from "./dialogs/DeleteQuestionDialogs";
import { SendResponseDialog } from "./dialogs/SendResponseDialog";
import { useQuestionActions } from "./hooks/useQuestionActions";
import { QA_PRIORITY_OPTIONS, QA_STATUS_OPTIONS } from "./messageOptions";
import { invalidateQACache } from "./qaValidation";
import { QuestionThreadDialog } from "./thread/QuestionThreadDialog";

interface QATableProps {
  questions: RoomQuestion[];
  total: number;
  perPage: number;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
}

export function QATable({
  questions,
  total,
  perPage,
  dataRoomId,
  organizationId,
  organizationSlug,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
}: QATableProps) {
  const { i18n, t } = useLingui();
  const readOnly = useRoomReadOnly();
  const statusOptions = useMemo(
    () => translateOptions(QA_STATUS_OPTIONS, t),
    [t],
  );
  const priorityOptions = useMemo(
    () => translateOptions(QA_PRIORITY_OPTIONS, t),
    [t],
  );
  const {
    isPending,
    pendingIds,
    responseQuestion,
    setResponseQuestion,
    deleteQuestionId,
    setDeleteQuestionId,
    handleTogglePublish,
    handleUpdateStatus,
    handleUpdatePriority,
    handleUpdateAssignedTo,
    handleDelete,
  } = useQuestionActions({ dataRoomId, organizationId, organizationSlug });
  const assignedMemberIds = useMemo(
    () => [
      ...new Set(
        questions
          .map((question) => question.assignedTo?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    ],
    [questions],
  );
  const { members, setSearch: setMemberSearch } = useMemberOptions({
    organizationSlug,
    organizationId,
    dataRoomId,
    includeIds: assignedMemberIds,
  });
  const [threadQuestionId, setThreadQuestionId] = React.useState<string | null>(
    null,
  );

  const memberOptions = useMemo(() => {
    const options: Array<{
      label: string;
      value: string;
      userId: string | null;
    }> = [{ label: t`Unassigned`, value: "unassigned", userId: null }];

    if (members.length > 0) {
      members.forEach((member) => {
        options.push({
          label: member.name || member.email,
          value: member.id,
          userId: member.id,
        });
      });
    }

    return options;
  }, [members, t]);

  const assignedToFilterOptions = useMemo(() => {
    const options = [{ label: t`Unassigned`, value: "unassigned" }];

    if (members.length > 0) {
      members.forEach((member) => {
        options.push({
          label: member.name || member.email,
          value: member.id,
        });
      });
    }

    return options;
  }, [members, t]);
  const [bulkDeleteQuestionIds, setBulkDeleteQuestionIds] = React.useState<
    string[] | null
  >(null);

  const columns = useMemo<ColumnDef<RoomQuestion>[]>(() => {
    return [
      createSelectColumn<RoomQuestion>({
        labels: { all: t`Select all`, row: t`Select row` },
        size: 40,
        disabled: readOnly,
      }),
      {
        id: "askedBy",
        accessorKey: "viewer",
        size: 180,
        minSize: 150,
        maxSize: 220,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Asked By`} />
          </div>
        ),
        enableSorting: true,
        cell: ({ row }): React.ReactNode => {
          const question = row.original;
          if (question.viewer) {
            return (
              <ViewerCell
                viewerName={null}
                viewerEmail={question.viewer.email}
                viewerId={question.viewer.id}
                isEmailVerified={question.viewer.verified ?? false}
                actorType="VIEWER"
                align="center"
              />
            );
          }
          if (question.user) {
            return (
              <ViewerCell
                viewerName={question.user.name ?? null}
                viewerEmail={question.user.email}
                actorType="USER"
                align="center"
              />
            );
          }
          return <ViewerCell align="center" />;
        },
        enableColumnFilter: true,
        meta: {
          label: t`Asked By`,
          variant: "text" as const,
          placeholder: t`Filter by name or email...`,
        },
      },
      {
        id: "question",
        accessorKey: "question",
        size: 500,
        minSize: 300,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Question`} />
        ),
        enableSorting: true,
        cell: ({ row }) => {
          const question = row.original;
          const hasAnswers = question._count.answers > 0;
          const isDisabled = hasAnswers && question.status === "CLOSED";
          const hasDraft = question.draftAnswer !== null;
          const hasPublished = question.publishedAnswer !== null;

          return (
            <div className="flex max-w-[600px] flex-col gap-3">
              <div className="max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
                <LinkifyText>{question.question}</LinkifyText>
              </div>
              {hasDraft && (
                <>
                  <div className="border-foreground-muted bg-muted/30 rounded-md border-l-2 py-2 pr-2 pl-3">
                    <div className="mb-1 flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        size="xs"
                        className="h-4 px-1.5 text-xs"
                      >
                        {t`Draft`}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
                      <LinkifyText>{question.draftAnswer?.answer}</LinkifyText>
                    </div>
                  </div>
                  {!readOnly ? (
                    <Button
                      variant="secondary"
                      text={t`Show Draft Response`}
                      onClick={() => {
                        setResponseQuestion({
                          id: question.id,
                          question: question.question,
                          draftAnswerId: question.draftAnswer?.id,
                          draftAnswer: question.draftAnswer?.answer,
                          isViewerQuestion: question.viewer !== null,
                        });
                      }}
                      disabled={pendingIds.has(question.id) || isDisabled}
                      aria-label={t`Show draft response`}
                      className="h-6 self-start text-xs"
                    />
                  ) : null}
                </>
              )}
              {!hasDraft && hasPublished && (
                <div className="border-foreground-muted bg-muted/30 rounded-md border-l-2 py-2 pr-2 pl-3">
                  <div className="text-muted-foreground max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
                    <LinkifyText>
                      {question.publishedAnswer?.answer}
                    </LinkifyText>
                  </div>
                </div>
              )}
              {!hasDraft && !hasPublished && !readOnly && (
                <Button
                  variant="secondary"
                  text={t`Send Response`}
                  onClick={() => {
                    setResponseQuestion({
                      id: question.id,
                      question: question.question,
                      isViewerQuestion: question.viewer !== null,
                    });
                  }}
                  disabled={pendingIds.has(question.id) || isDisabled}
                  aria-label={t`Send response`}
                  className="h-6 self-start text-xs"
                />
              )}
            </div>
          );
        },
        enableColumnFilter: false,
      },
      {
        id: "status",
        accessorKey: "status",
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        enableSorting: true,
        cell: ({ row }) => {
          const question = row.original;
          const status = question.status;
          const hasPublishedAnswer = question.publishedAnswer !== null;

          return (
            <BadgeDropdown
              value={status}
              options={statusOptions}
              onValueChange={(newStatus) => {
                handleUpdateStatus(question, newStatus);
              }}
              disabled={
                hasPublishedAnswer || pendingIds.has(question.id) || readOnly
              }
              align="center"
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Status`,
          variant: "multiSelect" as const,
          options: statusOptions,
          align: "center",
        },
      },
      {
        id: "isPublished",
        accessorKey: "isPublished",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Published`} />
          </div>
        ),
        cell: ({ row }) => {
          const question = row.original;
          const hasDraftAnswer = question.draftAnswer !== null;

          // A pending draft answer makes the question unpublishable.
          const isEffectivelyPublished =
            question.isPublished && !hasDraftAnswer;

          return (
            <div className="flex w-full items-center justify-center">
              <Switch
                checked={isEffectivelyPublished}
                onCheckedChange={(checked: boolean) => {
                  if (hasDraftAnswer) {
                    setResponseQuestion({
                      id: question.id,
                      question: question.question,
                      draftAnswerId: question.draftAnswer?.id,
                      draftAnswer: question.draftAnswer?.answer,
                      isViewerQuestion: question.viewer !== null,
                    });
                  } else if (checked !== question.isPublished) {
                    handleTogglePublish(question);
                  }
                }}
                disabled={pendingIds.has(question.id) || readOnly}
                aria-label={
                  hasDraftAnswer
                    ? t`Edit draft response to publish`
                    : question.isPublished
                      ? t`Unpublish question`
                      : t`Publish question`
                }
              />
            </div>
          );
        },
        enableSorting: true,
        enableColumnFilter: true,
        meta: {
          label: t`Published`,
          variant: "multiSelect" as const,
          options: [
            { label: t`Published`, value: "true" },
            { label: t`Not Published`, value: "false" },
          ],
        },
      },
      {
        id: "priority",
        accessorKey: "priority",
        size: 120,
        minSize: 100,
        maxSize: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Priority`} />
        ),
        enableSorting: true,
        cell: ({ row }) => {
          const question = row.original;
          const priority = question.priority;
          const hasPublishedAnswer = question.publishedAnswer !== null;

          return (
            <BadgeDropdown
              value={priority}
              options={priorityOptions}
              onValueChange={(newPriority) => {
                handleUpdatePriority(question, newPriority);
              }}
              disabled={
                hasPublishedAnswer || pendingIds.has(question.id) || readOnly
              }
              align="center"
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Priority`,
          variant: "multiSelect" as const,
          options: priorityOptions,
          align: "center",
        },
      },
      {
        id: "assignedToId",
        accessorKey: "assignedTo",
        size: 180,
        minSize: 150,
        maxSize: 220,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Assigned To`} />
          </div>
        ),
        cell: ({ row }): React.ReactNode => {
          const question = row.original;
          const assignedTo = question.assignedTo;
          const hasPublishedAnswer = question.publishedAnswer !== null;
          const assignedToValue = assignedTo ? assignedTo.id : "unassigned";
          const assignedToLabel = assignedTo
            ? assignedTo.name || assignedTo.email
            : t`Unassigned`;
          const assignedToColors = {
            unassignedCls: "bg-muted text-muted-foreground",
            assignedCls: "bg-info/10 text-info",
          };

          if (hasPublishedAnswer || pendingIds.has(question.id) || readOnly) {
            return (
              <div className="flex w-full justify-center">
                <Badge
                  variant="outline"
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    assignedTo
                      ? assignedToColors.assignedCls
                      : assignedToColors.unassignedCls,
                  )}
                >
                  <span className="shrink-0">{assignedToLabel}</span>
                  <Lock className="text-muted-foreground h-3 w-3 shrink-0 opacity-70" />
                </Badge>
              </div>
            );
          }

          return (
            <AssignedToSelector
              value={assignedToValue}
              options={memberOptions}
              onSearchChange={setMemberSearch}
              onValueChange={(newValue) => {
                const newAssignedToId =
                  newValue === "unassigned" ? null : newValue;
                handleUpdateAssignedTo(question, newAssignedToId);
              }}
              className={
                assignedTo
                  ? assignedToColors.assignedCls
                  : assignedToColors.unassignedCls
              }
            />
          );
        },
        enableSorting: false,
        enableColumnFilter: true,
        meta: {
          label: t`Assigned To`,
          variant: "multiSelect" as const,
          options: assignedToFilterOptions,
          align: "center",
        },
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Created`} />
          </div>
        ),
        cell: ({ row }) => {
          return (
            <div className="flex w-full justify-center">
              <FormattedDateTime
                date={row.original.createdAt}
                className="text-muted-foreground text-sm"
              />
            </div>
          );
        },
        enableSorting: true,
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const question = row.original;
          return (
            <div className="flex w-full justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                icon={<MessageSquare className="h-4 w-4" />}
                onClick={() => setThreadQuestionId(question.id)}
                disabled={isPending}
                aria-label={t`View thread`}
                tooltip={t`View thread`}
              />
              {!readOnly ? (
                <Button
                  variant="ghost-destructive-subtle"
                  size="icon"
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setDeleteQuestionId(question.id)}
                  disabled={isPending}
                  aria-label={t`Delete question`}
                  tooltip={t`Delete question`}
                />
              ) : null}
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
        enablePinning: true,
      },
    ];
  }, [
    t,
    statusOptions,
    priorityOptions,
    assignedToFilterOptions,
    isPending,
    pendingIds,
    handleUpdateStatus,
    handleTogglePublish,
    handleUpdatePriority,
    memberOptions,
    setMemberSearch,
    handleUpdateAssignedTo,
    setDeleteQuestionId,
    setResponseQuestion,
    readOnly,
  ]);

  const pageCount = Math.max(1, Math.ceil(total / perPage));

  const { table } = useDataTable({
    data: questions,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "createdAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: "qaPage",
      perPage: "qaPerPage",
      sort: "qaSort",
    },
    // Row identity must be the question id: index keys re-attach selection to
    // a different row after any refetch/sort and can bulk-delete the wrong one.
    getRowId: (row) => row.id,
  });

  const handleBulkDelete = useCallback(
    (questionIds: string[]) => {
      const questionCount = questionIds.length;
      const deletePromise = deleteQuestions({
        questionIds,
        dataRoomId,
        organizationId,
      });

      toast.promise(deletePromise, {
        loading: i18n._(
          plural(questionCount, {
            one: "Deleting # question...",
            other: "Deleting # questions...",
          }),
        ),
        success: async (result) => {
          if (result.success) {
            setBulkDeleteQuestionIds(null);
            table.resetRowSelection();
            await invalidateQACache(organizationSlug, dataRoomId);
            return i18n._(
              plural(questionCount, {
                one: "# question deleted successfully",
                other: "# questions deleted successfully",
              }),
            );
          }
          throw new Error(result.error || t`Failed to delete questions`);
        },
        error: (error) => {
          return error instanceof Error
            ? error.message
            : t`Failed to delete questions`;
        },
      });
    },
    [dataRoomId, i18n, organizationId, organizationSlug, table, t],
  );

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={questions.length > 0}
          fallback={t`Questions could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isLoading || isFetching || undefined}
        isLoading={isLoading}
        skeletonRowCount={perPage}
        emptyState={error ? null : <QATableEmptyState />}
        actionBar={
          readOnly ? undefined : (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              <TableActionBarAction
                variant="outline-destructive"
                size="icon"
                tooltip={t`Delete selected questions`}
                onClick={() => {
                  const selected = table
                    .getFilteredSelectedRowModel()
                    .rows.map((r) => r.original);
                  setBulkDeleteQuestionIds(
                    selected.map(
                      (roomQuestion: RoomQuestion) => roomQuestion.id,
                    ),
                  );
                }}
                disabled={isPending}
                icon={<Trash2 className="h-4 w-4" />}
              />
            </TableActionBar>
          )
        }
      >
        <TableToolbar table={table} disabled={isLoading} />
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading questions…`}
          </span>
        ) : null}
      </DataTable>

      <DeleteQuestionDialogs
        deleteQuestionId={deleteQuestionId}
        onDeleteQuestionIdChange={setDeleteQuestionId}
        onDelete={handleDelete}
        bulkDeleteQuestionIds={bulkDeleteQuestionIds}
        onBulkDeleteChange={setBulkDeleteQuestionIds}
        onBulkDelete={handleBulkDelete}
      />

      {responseQuestion ? (
        <SendResponseDialog
          isOpen
          onClose={() => setResponseQuestion(null)}
          onSuccess={() => {
            setResponseQuestion(null);
          }}
          questionId={responseQuestion.id}
          question={responseQuestion.question}
          draftAnswerId={responseQuestion.draftAnswerId}
          draftAnswer={responseQuestion.draftAnswer}
          isViewerQuestion={responseQuestion.isViewerQuestion}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
        />
      ) : null}

      {threadQuestionId ? (
        <QuestionThreadDialog
          key={threadQuestionId}
          isOpen
          onClose={() => setThreadQuestionId(null)}
          questionId={threadQuestionId}
          dataRoomId={dataRoomId}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          onShowDraft={(
            replyQuestionId,
            replyQuestion,
            draftAnswerId,
            draftAnswer,
            isViewerQuestion,
          ) => {
            setThreadQuestionId(null);
            setResponseQuestion({
              id: replyQuestionId,
              question: replyQuestion,
              draftAnswerId,
              draftAnswer,
              isViewerQuestion,
            });
          }}
        />
      ) : null}
    </>
  );
}
