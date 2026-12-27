"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Users } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { lockIcon, useAdvancedGate } from "@/features/billing";

import { CreateGroupDialog } from "./CreateGroupDialog";

interface CreateGroupButtonProps {
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
}

const CREATE_GROUP_SHORTCUT_KBD = (
  <KbdGroup>
    <Kbd>G</Kbd>
  </KbdGroup>
);

export function CreateGroupButton({
  dataRoomId,
  organizationId,
  organizationSlug,
}: CreateGroupButtonProps) {
  const { t } = useLingui();
  const groupsGate = useAdvancedGate(organizationSlug, "dataroomGroups");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleCreateGroup = useCallback(() => {
    groupsGate.guard(() => setIsDialogOpen(true));
  }, [groupsGate]);

  useKeyboardShortcut("g", handleCreateGroup, {
    priority: 1,
    enabled: groupsGate.dataReady,
  });

  return (
    <span className="inline-flex items-center">
      <Button
        onClick={handleCreateGroup}
        disabled={!groupsGate.dataReady}
        text={t`Create Group`}
        icon={lockIcon(groupsGate.locked, <Users className="h-4 w-4" />)}
        shortcut={CREATE_GROUP_SHORTCUT_KBD}
      />
      <CreateGroupDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSuccess={() => {
          setIsDialogOpen(false);
        }}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
      />
      {groupsGate.LimitDialog}
    </span>
  );
}
