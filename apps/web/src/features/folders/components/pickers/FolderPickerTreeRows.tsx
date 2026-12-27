"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { Folder, FolderPlus } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";

export const FOLDER_PICKER_SHELL_CLASS =
  "max-h-[400px] overflow-y-auto rounded-md border p-2";

/** Empty state: actionable create prompt when the caller allows it. */
export function FolderPickerEmptyState({
  onCreateFolder,
}: {
  onCreateFolder: () => void;
}) {
  const { t } = useLingui();
  return (
    <div className="flex flex-col items-start gap-1 px-2 py-3">
      <p className="text-foreground text-sm font-medium">
        <Trans>No folders yet</Trans>
      </p>
      <p className="text-muted-foreground text-xs">
        <Trans>Create a folder to move items into it.</Trans>
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={onCreateFolder}
        icon={<FolderPlus className="h-4 w-4" />}
        text={t`Create folder`}
      />
    </div>
  );
}

const ROW_CLASS =
  "hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left";

function isInnerButton(event: { target: EventTarget | null }) {
  return event.target instanceof HTMLElement
    ? event.target.closest("button")
    : null;
}

type FolderPickerTreeRowProps = {
  name: string;
  depth: number;
  selected: boolean;
  excluded: boolean;
  expanded: boolean;
  canExpand: boolean;
  loading?: boolean | undefined;
  disabled?: boolean | undefined;
  onToggleExpand: () => void;
  onSelect: (nextSelected: boolean) => void;
};

export function FolderPickerTreeRow({
  name,
  depth,
  selected,
  excluded,
  expanded,
  canExpand,
  loading = false,
  disabled = false,
  onToggleExpand,
  onSelect,
}: FolderPickerTreeRowProps) {
  const selectIfAllowed = () => {
    if (!excluded && !disabled) onSelect(!selected);
  };

  return (
    <div
      role="button"
      tabIndex={excluded || disabled ? -1 : 0}
      aria-disabled={excluded || disabled}
      aria-busy={loading || disabled}
      className={cn(
        ROW_CLASS,
        selected && "bg-muted",
        excluded || disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer",
      )}
      style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      onClick={(event: MouseEvent<HTMLDivElement>) => {
        if (isInnerButton(event)) return;
        selectIfAllowed();
      }}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (excluded || disabled) return;
        if (isInnerButton(event)) return;
        if (
          event.key === "Enter" ||
          event.key === " " ||
          event.key === "Spacebar"
        ) {
          event.preventDefault();
          selectIfAllowed();
        }
      }}
    >
      {canExpand ? (
        <ExpandRowCell
          isExpanded={expanded}
          canExpand
          onToggle={(event) => {
            event.stopPropagation();
            if (!disabled) onToggleExpand();
          }}
        />
      ) : (
        <div className="w-4 shrink-0" />
      )}
      <Checkbox
        checked={selected}
        onCheckedChange={(checked) => {
          if (!excluded && !disabled) onSelect(Boolean(checked));
        }}
        onClick={(event) => event.stopPropagation()}
        disabled={excluded || disabled}
      />
      {loading ? (
        <Spinner className="text-muted-foreground h-4 w-4 shrink-0" />
      ) : (
        <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
      )}
      <span className="text-muted-foreground min-w-0 text-sm">
        <ScrollText>{name}</ScrollText>
      </span>
    </div>
  );
}

type FolderTreeRowProps = {
  selected: boolean;
  label: string;
  disabled?: boolean | undefined;
  onSelectRoot: () => void;
};

export function FolderPickerTreeRootRow({
  selected,
  label,
  disabled = false,
  onSelectRoot,
}: FolderTreeRowProps) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      className={cn(
        ROW_CLASS,
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
      onClick={(event) => {
        if (isInnerButton(event) || disabled) return;
        onSelectRoot();
      }}
      onKeyDown={(event) => {
        if (isInnerButton(event) || disabled) return;
        if (
          event.key === "Enter" ||
          event.key === " " ||
          event.key === "Spacebar"
        ) {
          event.preventDefault();
          onSelectRoot();
        }
      }}
    >
      <Checkbox
        checked={selected}
        onCheckedChange={() => {
          if (!disabled) onSelectRoot();
        }}
        disabled={disabled}
      />
      <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
      <span className="text-muted-foreground text-sm font-medium">{label}</span>
    </div>
  );
}
