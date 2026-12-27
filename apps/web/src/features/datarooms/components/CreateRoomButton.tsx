"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { LockerIcon } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { PowerIcon, useRoomCapGate } from "@/features/billing";
import { useActiveOrganization } from "@/features/organization";

import { CreateDataroomDialog } from "./CreateDataroomDialog";

interface CreateRoomButtonProps {
  onSuccess?: (() => void) | undefined;
  size?: "default" | "sm" | "lg" | "icon" | undefined;
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | "destructive"
    | undefined;
  children?: React.ReactNode | undefined;
  tooltip?: string | undefined;
  organizationSlug?: string | undefined;
}

export const CreateRoomButton = ({
  onSuccess,
  size = "sm",
  variant = "default",
  tooltip,
  organizationSlug: organizationSlugProp,
}: CreateRoomButtonProps) => {
  const { t } = useLingui();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const { activeOrganization } = useActiveOrganization();
  const organizationSlug =
    organizationSlugProp ?? activeOrganization?.slug ?? "";

  const { guard, dataReady, atCapacity, LimitDialog } = useRoomCapGate({
    organizationSlug,
    enabled: Boolean(organizationSlug),
  });

  const handleSuccess = () => {
    onSuccess?.();
  };

  const openCreate = useCallback(() => {
    guard(() => setIsDialogOpen(true));
  }, [guard]);

  useKeyboardShortcut("d", openCreate, {
    priority: 1,
    enabled: dataReady,
  });

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={openCreate}
        disabled={!dataReady}
        icon={
          atCapacity ? (
            <PowerIcon className="h-4 w-4" />
          ) : (
            <LockerIcon className="h-4 w-4" />
          )
        }
        text={t`Create New`}
        tooltip={tooltip}
        shortcut={
          <KbdGroup>
            <Kbd>D</Kbd>
          </KbdGroup>
        }
      />

      <CreateDataroomDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSuccess={handleSuccess}
        organizationSlug={organizationSlug}
      />
      {LimitDialog}
    </>
  );
};
