"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { InlineEditableText } from "@/components/common/InlineEditableText";

export interface InlineSubtaskTitleProps {
  value: string;
  isComplete: boolean;
  disabled?: boolean | undefined;
  startInEditMode?: boolean | undefined;
  rightAccessory?: ReactNode | undefined;
  onDraftChange: (title: string) => void;
  onDiscardEdit: () => void;
  onCommit: (title: string) => void;
}

export function InlineSubtaskTitle({
  value,
  isComplete,
  disabled,
  startInEditMode = false,
  rightAccessory,
  onDraftChange,
  onDiscardEdit,
  onCommit,
}: InlineSubtaskTitleProps) {
  const { t } = useLingui();
  const untitledLabel = t`Untitled subtask`;

  return (
    <div className="relative min-w-0 flex-1">
      <InlineEditableText
        value={value}
        disabled={disabled}
        startInEditMode={startInEditMode}
        emptyCommitValue={untitledLabel}
        emptyDisplay={untitledLabel}
        placeholder={t`Subtask title`}
        className="w-full"
        buttonClassName={cn(
          "w-full px-1 py-0.5 text-sm",
          rightAccessory && "pr-14",
        )}
        textClassName={cn(
          "truncate",
          isComplete && "text-muted-foreground line-through",
        )}
        inputClassName="h-auto border-0 bg-transparent px-1 py-0.5 text-sm shadow-none focus-visible:ring-0"
        editIconVisibility="hover"
        editIconClassName="h-3 w-3"
        onChange={onDraftChange}
        onCancel={onDiscardEdit}
        onCommit={(next) => {
          onDiscardEdit();
          onCommit(next);
        }}
      />
      {rightAccessory ? (
        <div className="absolute top-1/2 right-0 -translate-y-1/2">
          {rightAccessory}
        </div>
      ) : null}
    </div>
  );
}
