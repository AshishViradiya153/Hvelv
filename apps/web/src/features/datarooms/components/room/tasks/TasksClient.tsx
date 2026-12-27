"use client";

import { useCallback, useState } from "react";
import { Plural, Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { TasksBoard } from "@/features/datarooms/components/room/tasks/board/TasksBoard";
import { TasksEmptyState } from "@/features/datarooms/components/room/tasks/board/TasksEmptyState";
import { TasksStatusFilters } from "@/features/datarooms/components/room/tasks/board/TasksStatusFilters";
import { useCreateTaskSheet } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheetProvider";
import useTasksSummary from "@/features/datarooms/hooks/tasks/useTasksSummary";
import {
  DEFAULT_TASK_BOX_FILTER,
  type TaskBoxFilter,
  type TaskRequestAttention,
} from "@/features/datarooms/lib";
import { invalidateRoomTasks } from "@/lib/query/invalidation";

interface TasksClientProps {
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
}

export function TasksClient({
  organizationSlug,
  organizationId,
  dataRoomId,
}: TasksClientProps) {
  const { openTaskDetails } = useCreateTaskSheet();

  const [taskFilter, setTaskFilter] = useState<TaskBoxFilter>(
    DEFAULT_TASK_BOX_FILTER,
  );
  const [attention, setAttention] = useState<TaskRequestAttention | null>(null);

  const {
    boxCounts,
    total: filteredTaskTotal,
    sections,
    unSectionedTaskCount,
    awaitingReview,
    overdueRequests,
    isPending,
    isFetching,
  } = useTasksSummary({
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    taskFilter,
    attention,
  });

  const attentionQueueEmpty =
    boxCounts != null &&
    ((attention === "needs_review" && awaitingReview === 0) ||
      (attention === "overdue_request" && overdueRequests === 0));
  const activeAttention = attentionQueueEmpty ? null : attention;
  const [prevAttentionSync, setPrevAttentionSync] = useState({
    attention,
    queueEmpty: attentionQueueEmpty,
  });
  if (
    prevAttentionSync.attention !== attention ||
    prevAttentionSync.queueEmpty !== attentionQueueEmpty
  ) {
    setPrevAttentionSync({ attention, queueEmpty: attentionQueueEmpty });
    if (attentionQueueEmpty) setAttention(null);
  }

  const selectBoxFilter = (next: TaskBoxFilter) => {
    setAttention(null);
    setTaskFilter(next);
  };

  const selectAttention = (next: TaskRequestAttention) => {
    if (attention === next) {
      setAttention(null);
      return;
    }
    setAttention(next);
    setTaskFilter("all");
  };

  const clearAttention = () => {
    setAttention(null);
  };

  const tasksExistInDataroom = (boxCounts?.all ?? 0) > 0;
  const hasSections = sections.length > 0;
  const hasArchivedTasks = (boxCounts?.archived ?? 0) > 0;
  const hasAnyTasks = tasksExistInDataroom || hasSections || hasArchivedTasks;
  const showAttentionBanner = awaitingReview > 0 || overdueRequests > 0;

  const handleTasksMutate = useCallback(
    () => void invalidateRoomTasks(organizationSlug, dataRoomId),
    [organizationSlug, dataRoomId],
  );

  const showSkeleton = isPending && !hasAnyTasks;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <TasksStatusFilters
        boxCounts={boxCounts}
        selectedFilter={taskFilter}
        onSelectFilter={selectBoxFilter}
        isLoading={showSkeleton}
      />

      {!showSkeleton && !hasAnyTasks ? (
        <TasksEmptyState />
      ) : (
        <>
          {showAttentionBanner ? (
            <div className="border-border bg-muted/40 flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
                {awaitingReview > 0 ? (
                  <button
                    type="button"
                    onClick={() => selectAttention("needs_review")}
                    aria-pressed={activeAttention === "needs_review"}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-left font-medium underline-offset-3 hover:underline hover:decoration-dotted",
                      "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                      activeAttention === "needs_review"
                        ? "bg-background text-foreground ring-border ring-1"
                        : "text-foreground",
                    )}
                  >
                    <Plural
                      value={awaitingReview}
                      one="# request needs review"
                      other="# requests need review"
                    />
                  </button>
                ) : null}
                {awaitingReview > 0 && overdueRequests > 0 ? (
                  <span className="text-muted-foreground" aria-hidden>
                    ·
                  </span>
                ) : null}
                {overdueRequests > 0 ? (
                  <button
                    type="button"
                    onClick={() => selectAttention("overdue_request")}
                    aria-pressed={activeAttention === "overdue_request"}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-left font-medium underline-offset-3 hover:underline hover:decoration-dotted",
                      "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                      activeAttention === "overdue_request"
                        ? "bg-destructive/10 text-destructive ring-destructive/30 ring-1"
                        : "text-destructive",
                    )}
                  >
                    <Plural
                      value={overdueRequests}
                      one="# overdue request"
                      other="# overdue requests"
                    />
                  </button>
                ) : null}
              </div>
              {activeAttention ? (
                <p className="text-muted-foreground text-xs">
                  {activeAttention === "needs_review" ? (
                    <Trans>Open a task to review uploaded files.</Trans>
                  ) : (
                    <Trans>
                      Past due. Still waiting on files, or finish / waive the
                      request.
                    </Trans>
                  )}
                </p>
              ) : null}
            </div>
          ) : null}

          {activeAttention ? (
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
                  activeAttention === "overdue_request"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-foreground/5 text-foreground",
                )}
              >
                {activeAttention === "needs_review" ? (
                  <Trans>Needs review</Trans>
                ) : (
                  <Trans>Overdue requests</Trans>
                )}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onClick={clearAttention}
                text={<Trans>Clear</Trans>}
                icon={<X className="size-3.5" aria-hidden />}
              />
            </div>
          ) : null}

          <TasksBoard
            sections={sections}
            unSectionedTaskCount={unSectionedTaskCount}
            filteredTaskTotal={filteredTaskTotal}
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            dataRoomId={dataRoomId}
            taskFilter={taskFilter}
            attention={activeAttention}
            isFetching={isFetching}
            isLoading={showSkeleton}
            onOpenTask={openTaskDetails}
            onTasksMutate={handleTasksMutate}
          />
        </>
      )}
    </div>
  );
}
