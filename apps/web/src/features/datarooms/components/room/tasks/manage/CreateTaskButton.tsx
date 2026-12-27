"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ListPlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { lockIcon } from "@/features/billing";

import { useCreateTaskSheet } from "./CreateTaskSheetProvider";

export function CreateTaskButton({
  showShortcut = true,
}: {
  showShortcut?: boolean | undefined;
}) {
  const { t } = useLingui();
  const { openCreateTaskSheet, tasksGate } = useCreateTaskSheet();

  const onCreate = useCallback(() => {
    tasksGate.guard(openCreateTaskSheet);
  }, [openCreateTaskSheet, tasksGate]);

  useKeyboardShortcut(["n"], onCreate, {
    enabled: showShortcut && tasksGate.dataReady,
  });

  return (
    <Button
      onClick={onCreate}
      disabled={!tasksGate.dataReady}
      text={t`Create task`}
      icon={lockIcon(tasksGate.locked, <ListPlus className="h-4 w-4" />)}
      shortcut={
        showShortcut ? (
          <KbdGroup>
            <Kbd>N</Kbd>
          </KbdGroup>
        ) : undefined
      }
    />
  );
}
