"use client";

import type { Dispatch, SetStateAction } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";

import { TaskCommentsSection } from "@/features/datarooms/components/room/tasks/detail/TaskCommentsSection";
import { TaskSubtasksSection } from "@/features/datarooms/components/room/tasks/detail/TaskSubtasksSection";
import { CollapsibleTaskSection } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet/fields/CollapsibleTaskSection";
import { TaskSubmissionReview } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet/fields/TaskSubmissionReview";
import type { BoardItemRequestStatus } from "@/features/datarooms/schemas/board";
import {
  effectiveRequestStatus,
  requestStatusLabel,
  requestStatusVariant,
} from "@/features/datarooms/schemas/requests";
import type { BoardItemSubmissionSummary } from "@/lib/actions/board";

export interface TaskOpenSections {
  submissions: boolean;
  subtasks: boolean;
  comments: boolean;
}

export interface Props {
  taskId: string | null;
  disabled: boolean;
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
  notifyTasksBoardChanged: () => void;
  openSections: TaskOpenSections;
  onOpenSectionsChange: Dispatch<SetStateAction<TaskOpenSections>>;
  showSubmissions?: boolean | undefined;
  requestStatus?: BoardItemRequestStatus | null | undefined;
  submissions?: BoardItemSubmissionSummary[] | undefined;
  onSubmissionReviewed?:
    | ((outcome: {
        requestStatus: BoardItemRequestStatus;
        submissions: BoardItemSubmissionSummary[];
      }) => void)
    | undefined;
}

export function TaskCollapsibleSections({
  taskId,
  disabled,
  organizationSlug,
  organizationId,
  dataRoomId,
  notifyTasksBoardChanged,
  openSections,
  onOpenSectionsChange,
  showSubmissions = false,
  requestStatus = null,
  submissions = [],
  onSubmissionReviewed,
}: Props) {
  const { t, i18n } = useLingui();
  const effectiveStatus = effectiveRequestStatus(requestStatus);

  return (
    <>
      {showSubmissions && taskId && onSubmissionReviewed ? (
        <CollapsibleTaskSection
          title={t`Submissions`}
          aside={
            <Badge variant={requestStatusVariant(effectiveStatus)} size="xs">
              {requestStatusLabel(effectiveStatus, (d) => i18n._(d))}
            </Badge>
          }
          open={openSections.submissions}
          collapseLabel={t`Collapse submissions`}
          expandLabel={t`Expand submissions`}
          onToggle={() =>
            onOpenSectionsChange((v) => ({
              ...v,
              submissions: !v.submissions,
            }))
          }
        >
          <TaskSubmissionReview
            organizationId={organizationId}
            dataRoomId={dataRoomId}
            taskId={taskId}
            requestStatus={requestStatus}
            submissions={submissions}
            disabled={disabled}
            onReviewed={onSubmissionReviewed}
          />
        </CollapsibleTaskSection>
      ) : null}

      <CollapsibleTaskSection
        title={t`Subtasks`}
        open={openSections.subtasks}
        collapseLabel={t`Collapse subtasks`}
        expandLabel={t`Expand subtasks`}
        onToggle={() =>
          onOpenSectionsChange((v) => ({ ...v, subtasks: !v.subtasks }))
        }
      >
        <TaskSubtasksSection
          parentTaskId={taskId}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          disabled={disabled}
          hideHeader
          onTasksMutate={notifyTasksBoardChanged}
        />
      </CollapsibleTaskSection>

      <CollapsibleTaskSection
        title={t`Comments`}
        open={openSections.comments}
        collapseLabel={t`Collapse comments`}
        expandLabel={t`Expand comments`}
        onToggle={() =>
          onOpenSectionsChange((v) => ({ ...v, comments: !v.comments }))
        }
      >
        <TaskCommentsSection
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          dataroomId={dataRoomId}
          itemId={taskId}
          disabled={disabled}
          hideHeader
          onCommentsChanged={notifyTasksBoardChanged}
        />
      </CollapsibleTaskSection>
    </>
  );
}
