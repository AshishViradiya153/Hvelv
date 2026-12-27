"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ListPlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { useCreateSection } from "@/features/content/hooks/useCreateSection";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";

interface CreateSectionButtonProps {
  organizationSlug: string;
  dataRoomId?: string | undefined;
  parentFolderId?: string | null | undefined;
  size?: "default" | "sm" | "lg" | "icon" | undefined;
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | "destructive"
    | undefined;
  tooltip?: string | undefined;
}

export function CreateSectionButton({
  organizationSlug,
  dataRoomId,
  parentFolderId,
  size = "icon",
  variant = "outline",
  tooltip,
}: CreateSectionButtonProps) {
  const { t } = useLingui();
  const openFolderId = useOpenFolderId();
  const parentId = parentFolderId !== undefined ? parentFolderId : openFolderId;
  const { createSection, isCreating } = useCreateSection({
    organizationSlug,
    dataRoomId,
  });

  const handleCreate = useCallback(() => {
    void createSection({ parentId: parentId ?? null });
  }, [createSection, parentId]);

  useKeyboardShortcut("e", handleCreate, {
    priority: 1,
    enabled: !isCreating,
  });

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={isCreating}
      loading={isCreating}
      tooltip={tooltip ?? t`Add Section`}
      aria-label={tooltip ?? t`Add Section`}
      shortcut={
        <KbdGroup>
          <Kbd>E</Kbd>
        </KbdGroup>
      }
      icon={<ListPlus className="h-4 w-4" />}
      onClick={handleCreate}
    />
  );
}
