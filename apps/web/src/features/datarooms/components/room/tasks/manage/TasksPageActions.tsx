"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Layers } from "@hvelv/ui/components/icons";

import { lockIcon } from "@/features/billing";

import { CreateTaskButton } from "./CreateTaskButton";
import { useCreateTaskSheet } from "./CreateTaskSheetProvider";

export function TasksPageActions() {
  const { t } = useLingui();
  const { openCreateSection, tasksGate } = useCreateTaskSheet();

  const onAddSection = useCallback(() => {
    tasksGate.guard(openCreateSection);
  }, [openCreateSection, tasksGate]);

  const sectionIcon = lockIcon(
    tasksGate.locked,
    <Layers className="h-4 w-4" />,
  );

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <Button
        variant="outline"
        size="icon"
        onClick={onAddSection}
        disabled={!tasksGate.dataReady}
        icon={sectionIcon}
        aria-label={t`Add section`}
        tooltip={t`Add section`}
        className="sm:hidden"
      />
      <Button
        variant="outline"
        onClick={onAddSection}
        disabled={!tasksGate.dataReady}
        text={t`Add section`}
        icon={sectionIcon}
        className="hidden sm:inline-flex"
      />
      <CreateTaskButton />
    </div>
  );
}
