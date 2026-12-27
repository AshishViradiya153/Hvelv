"use client";

import { useMemo, useState, useTransition } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { translateOptions } from "@hvelv/shared/lib/i18n/msgTr";
import { BadgeDropdown } from "@hvelv/ui/components/badgeDropdown";
import { Button } from "@hvelv/ui/components/button";
import { ChevronDown, MessageSquarePlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { lockIcon, PowerIcon, useAdvancedGate } from "@/features/billing";
import { updateRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";

import { AddQuestionDialog } from "./dialogs/AddQuestionDialog";
import { useQaAttachOptions } from "./hooks/useQaAttachOptions";

interface QAPageActionsProps {
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  enableQA: boolean;
}

const ENABLE_QA_OPTIONS = [
  {
    label: msg`Enabled Q&A`,
    value: "enabled" as const,
    variant: "success" as const,
  },
  {
    label: msg`Disabled Q&A`,
    value: "disabled" as const,
    variant: "neutral" as const,
  },
];

export function QAPageActions({
  dataRoomId,
  organizationId,
  organizationSlug,
  enableQA,
}: QAPageActionsProps) {
  const { t } = useLingui();
  const enableQaOptions = useMemo(
    () => translateOptions(ENABLE_QA_OPTIONS, t),
    [t],
  );
  const qaGate = useAdvancedGate(organizationSlug, "qa");
  const [isPending, startTransition] = useTransition();
  const [localEnableQA, setLocalEnableQA] = useState(enableQA);
  const [isAddQuestionOpen, setAddQuestionOpen] = useState(false);
  const attachOptions = useQaAttachOptions(
    dataRoomId,
    organizationId,
    isAddQuestionOpen,
  );

  const [prevEnableQA, setPrevEnableQA] = useState(enableQA);
  const [prevIsPending, setPrevIsPending] = useState(isPending);
  if (prevEnableQA !== enableQA || prevIsPending !== isPending) {
    setPrevEnableQA(enableQA);
    setPrevIsPending(isPending);
    if (!isPending) {
      setLocalEnableQA(enableQA);
    }
  }

  const handleEnableQAChange = (value: "enabled" | "disabled") => {
    qaGate.guard(() => {
      const newValue = value === "enabled";
      setLocalEnableQA(newValue);

      startTransition(async () => {
        try {
          const result = await updateRoom({
            dataRoomId,
            enableQA: newValue,
            organizationId,
          });

          if (!result.success) {
            setLocalEnableQA(!newValue);
            toast.error(t`Failed to update Q&A settings`, {
              description: result.error || t`An error occurred`,
            });
            return;
          }

          // Room header/QA gating reads the room cache - refresh it so the
          // toggle survives navigation instead of reverting visually.
          await invalidateOrgRooms(organizationSlug);
          toast.success(
            newValue
              ? t`Q&A enabled for visitors`
              : t`Q&A disabled for visitors`,
          );
        } catch (error) {
          setLocalEnableQA(!newValue);
          console.error("Error updating Q&A settings:", error);
          toast.error(t`Failed to update Q&A settings`, {
            description: t`An unexpected error occurred`,
          });
        }
      });
    });
  };

  const handleAddQuestion = () => {
    qaGate.guard(() => setAddQuestionOpen(true));
  };

  useKeyboardShortcut(["n"], handleAddQuestion, {
    enabled: qaGate.dataReady,
  });

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3">
      <BadgeDropdown
        value={localEnableQA ? "enabled" : "disabled"}
        options={enableQaOptions}
        onValueChange={handleEnableQAChange}
        disabled={isPending || !qaGate.dataReady}
        align="start"
        dropdownIcon={
          qaGate.locked ? (
            <PowerIcon className="text-primary size-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )
        }
      />
      <Button
        icon={lockIcon(
          qaGate.locked,
          <MessageSquarePlus className="h-4 w-4" />,
        )}
        text={t`Add Q&A`}
        onClick={handleAddQuestion}
        disabled={!qaGate.dataReady}
        shortcut={
          <KbdGroup>
            <Kbd>N</Kbd>
          </KbdGroup>
        }
      />
      <AddQuestionDialog
        isOpen={isAddQuestionOpen}
        onClose={() => setAddQuestionOpen(false)}
        onSuccess={() => {}}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        documentOptions={attachOptions}
      />
      {qaGate.LimitDialog}
    </div>
  );
}
