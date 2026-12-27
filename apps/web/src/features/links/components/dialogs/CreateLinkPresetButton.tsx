"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { PowerIcon, usePlanResourceGate } from "@/features/billing";
import useLinkPresets from "@/features/links/hooks/useLinkPresets";
import { useOrg } from "@/features/organization";
import { settingsNewUrl } from "@/lib/utils/routes/settingsRoutes";

interface CreateLinkPresetButtonProps {
  organizationSlug: string;
}

const LINK_PRESET_KBD = (
  <KbdGroup>
    <Kbd>P</Kbd>
  </KbdGroup>
);

export function CreateLinkPresetButton({
  organizationSlug,
}: CreateLinkPresetButtonProps) {
  const { t } = useLingui();
  const router = useRouter();
  const { organizationId } = useOrg();
  const buttonText = t`Create`;

  const { total: presetsTotal, isPending: presetsIsPending } = useLinkPresets({
    organizationSlug,
    organizationId,
  });

  const { guard, dataReady, atCapacity, LimitDialog } = usePlanResourceGate({
    organizationSlug,
    resource: "linkPresets",
    count: presetsTotal,
    countIsPending: Boolean(presetsIsPending),
  });

  const handleCreateLinkPreset = useCallback(() => {
    guard(() => {
      router.push(settingsNewUrl(organizationSlug, "linkpreset"));
    });
  }, [guard, organizationSlug, router]);

  useKeyboardShortcut("p", handleCreateLinkPreset, { priority: 1 });

  return (
    <>
      <Button
        text={buttonText}
        icon={
          atCapacity ? (
            <PowerIcon className="h-4 w-4" />
          ) : (
            <Plus className="h-4 w-4" />
          )
        }
        onClick={handleCreateLinkPreset}
        disabled={!dataReady}
        shortcut={LINK_PRESET_KBD}
      />
      {LimitDialog}
    </>
  );
}
