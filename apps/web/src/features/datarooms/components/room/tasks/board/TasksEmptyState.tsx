"use client";

import { useCallback } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Layers, ListTodo } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { lockIcon } from "@/features/billing";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { CreateTaskButton } from "@/features/datarooms/components/room/tasks/manage/CreateTaskButton";
import { useCreateTaskSheet } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheetProvider";

export function TasksEmptyState() {
  const { t } = useLingui();
  const readOnly = useRoomReadOnly();
  const { openCreateSection, tasksGate } = useCreateTaskSheet();

  const onAddSection = useCallback(() => {
    tasksGate.guard(openCreateSection);
  }, [openCreateSection, tasksGate]);

  return (
    <EmptyStateCard
      fullHeight={false}
      icon={ListTodo}
      title={<Trans>No tasks yet</Trans>}
      description={
        <Trans>
          Create tasks to track due diligence, document requests, and other work
          across your data room.
        </Trans>
      }
    >
      {!readOnly ? (
        <>
          <Button
            variant="outline"
            onClick={onAddSection}
            disabled={!tasksGate.dataReady}
            text={t`Add section`}
            icon={lockIcon(tasksGate.locked, <Layers className="h-4 w-4" />)}
          />
          <CreateTaskButton showShortcut={false} />
        </>
      ) : null}
    </EmptyStateCard>
  );
}
