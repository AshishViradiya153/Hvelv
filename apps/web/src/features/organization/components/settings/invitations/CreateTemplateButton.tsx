/* @license Enterprise */

"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { lockIcon } from "@/features/billing";

import { TemplateDialog } from "./TemplateDialog";

const CREATE_SHORTCUT = { priority: 1 } as const;

function CreateShortcut() {
  return (
    <KbdGroup>
      <Kbd>I</Kbd>
    </KbdGroup>
  );
}

interface Props {
  organizationId: string;
  organizationName?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  onCreateClick: () => void;
  shortcutEnabled?: boolean | undefined;
  locked?: boolean | undefined;
  dataReady?: boolean | undefined;
}

export function CreateTemplateButton({
  organizationId,
  organizationName,
  open,
  onOpenChange,
  onSaved,
  onCreateClick,
  shortcutEnabled = true,
  locked = false,
  dataReady = true,
}: Props) {
  const { t } = useLingui();
  const shortcutKbd = useMemo(() => <CreateShortcut />, []);

  useKeyboardShortcut("i", onCreateClick, {
    ...CREATE_SHORTCUT,
    enabled: shortcutEnabled && !open && dataReady,
  });

  return (
    <>
      <Button
        type="button"
        icon={lockIcon(locked, <Plus className="h-4 w-4" />)}
        text={t`Create template`}
        onClick={onCreateClick}
        disabled={!dataReady}
        shortcut={shortcutKbd}
      />
      <TemplateDialog
        open={open}
        onOpenChange={onOpenChange}
        organizationId={organizationId}
        organizationName={organizationName}
        onSaved={onSaved}
      />
    </>
  );
}

interface TriggerProps {
  onClick: () => void;
  locked?: boolean | undefined;
}

export function CreateTrigger({ onClick, locked = false }: TriggerProps) {
  const { t } = useLingui();

  return (
    <Button
      type="button"
      onClick={onClick}
      icon={lockIcon(locked, <Plus className="h-4 w-4" />)}
      text={t`Create template`}
      shortcut={<CreateShortcut />}
    />
  );
}
