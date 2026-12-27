"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { MessageSquare, MessageSquarePlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { lockIcon, useAdvancedGate } from "@/features/billing";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";

import { AddQuestionDialog } from "./dialogs/AddQuestionDialog";
import { useQaAttachOptions } from "./hooks/useQaAttachOptions";

interface QAEmptyStateProps {
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
}

export function QAEmptyState({
  organizationSlug,
  organizationId,
  dataRoomId,
}: QAEmptyStateProps) {
  const { t } = useLingui();
  const readOnly = useRoomReadOnly();
  const qaGate = useAdvancedGate(organizationSlug, "qa");
  const [isAddQuestionOpen, setAddQuestionOpen] = useState(false);
  const attachOptions = useQaAttachOptions(
    dataRoomId,
    organizationId,
    isAddQuestionOpen,
  );

  const handleAddQuestion = () => {
    qaGate.guard(() => setAddQuestionOpen(true));
  };

  return (
    <>
      <EmptyStateCard
        icon={MessageSquare}
        title={<Trans>No questions yet</Trans>}
        description={
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>N</Kbd>
            </KbdGroup>{" "}
            to add a question, or wait for viewers to ask in the Q&A section.
          </Trans>
        }
      >
        {!readOnly ? (
          <Button
            icon={lockIcon(
              qaGate.locked,
              <MessageSquarePlus className="h-4 w-4" />,
            )}
            text={t`Ask a question`}
            onClick={handleAddQuestion}
            disabled={!qaGate.dataReady}
            shortcut={
              <KbdGroup>
                <Kbd>N</Kbd>
              </KbdGroup>
            }
          />
        ) : null}
      </EmptyStateCard>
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
    </>
  );
}
