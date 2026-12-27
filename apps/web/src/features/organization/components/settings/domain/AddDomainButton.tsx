"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { lockIcon, useAdvancedGate } from "@/features/billing";
import { DOMAIN } from "@/lib/i18n/globalTerms";

import { AddDomainDialog } from "./AddDomainDialog";

interface AddDomainButtonProps {
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
  text?: string | undefined;
}

const ADD_DOMAIN_SHORTCUT_KBD = (
  <KbdGroup>
    <Kbd>D</Kbd>
  </KbdGroup>
);

export function AddDomainButton({
  organizationSlug,
  onSuccess,
  text,
}: AddDomainButtonProps) {
  const { t } = useLingui();
  const buttonText = text ?? t`Add ${DOMAIN}`;
  const [open, setOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const { guard, dataReady, locked, LimitDialog } = useAdvancedGate(
    organizationSlug,
    "docLinkDomain",
  );

  const handleOpenDialog = useCallback(() => {
    guard(() => {
      setDialogKey((key) => key + 1);
      setOpen(true);
    });
  }, [guard]);

  useKeyboardShortcut("d", handleOpenDialog, {
    priority: 1,
    enabled: dataReady && !open,
  });

  return (
    <>
      <Button
        text={buttonText}
        icon={lockIcon(locked, <Plus className="h-4 w-4" />)}
        onClick={handleOpenDialog}
        disabled={!dataReady}
        shortcut={ADD_DOMAIN_SHORTCUT_KBD}
      />
      <AddDomainDialog
        key={dialogKey}
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => {
          setOpen(false);
          onSuccess?.();
        }}
      />
      {LimitDialog}
    </>
  );
}
