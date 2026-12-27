/* @license Enterprise */

"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { UserPlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { AddMemberDialog } from "./AddMemberDialog";
import type { AddMemberButtonProps } from "./MembersPageClient";

export function AddMemberButton({
  organizationId,
  onSuccess,
}: AddMemberButtonProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);

  const openAddMember = useCallback(() => setOpen(true), []);
  useKeyboardShortcut("m", openAddMember, { priority: 1 });

  return (
    <>
      <Button
        onClick={openAddMember}
        icon={<UserPlus className="h-4 w-4" />}
        text={t`Add Member`}
        shortcut={
          <KbdGroup>
            <Kbd>M</Kbd>
          </KbdGroup>
        }
      />
      <AddMemberDialog
        open={open}
        onOpenChange={setOpen}
        organizationId={organizationId}
        onSuccess={onSuccess}
      />
    </>
  );
}
