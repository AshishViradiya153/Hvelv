"use client";

import { memo, useCallback, useMemo, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Switch } from "@hvelv/ui/components/switch";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { PowerIcon } from "@/features/billing";

type UploadUpdateMode = "none" | "replace" | "version";

interface ManageLockLike {
  locked: boolean;
  guard: (onAllow: () => void) => void;
}

interface ManageToggleLike {
  disabled: boolean;
  thumbIcon?: ReactNode | undefined;
  onCheckedChange?:
    ((next: boolean, set: (value: boolean) => void) => void) | undefined;
}

interface FolderUploadRowProps {
  id: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean | undefined;
}

export const FolderUploadRow = memo(function FolderUploadRow({
  id,
  checked,
  onCheckedChange,
  disabled,
}: FolderUploadRowProps) {
  const { t } = useLingui();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="flex flex-col gap-0.5">
        <div className="text-sm font-medium">{t`Allow folder uploads`}</div>
        <div className="text-muted-foreground text-xs">
          {t`When off, viewers can only upload individual files.`}
        </div>
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </div>
  );
});

interface ManageSubmissionsRowsProps {
  idPrefix: string;
  updateMode: UploadUpdateMode;
  onUpdateModeChange: (mode: UploadUpdateMode) => void;
  deleteEnabled: boolean;
  onDeleteEnabledChange: (next: boolean) => void;
  disabled?: boolean | undefined;
  manageLock: ManageLockLike;
  manageToggle: ManageToggleLike;
}

export const ManageSubmissionsRows = memo(function ManageSubmissionsRows({
  idPrefix,
  updateMode,
  onUpdateModeChange,
  deleteEnabled,
  onDeleteEnabledChange,
  disabled,
  manageLock,
  manageToggle,
}: ManageSubmissionsRowsProps) {
  const { t } = useLingui();

  const updateOptions = useMemo(
    () => [
      { value: "none", label: t`Not allowed` },
      {
        value: "replace",
        label: t`Replace`,
        description: t`Swap in a corrected file`,
        icon: manageLock.locked ? (
          <PowerIcon className="text-primary size-3.5" />
        ) : undefined,
      },
      {
        value: "version",
        label: t`Version update`,
        description: t`Add a new version, keep the name`,
        icon: manageLock.locked ? (
          <PowerIcon className="text-primary size-3.5" />
        ) : undefined,
      },
    ],
    [t, manageLock.locked],
  );

  const handleUpdateChange = useCallback(
    (value: string | null) => {
      if (value === "none" || value == null) {
        onUpdateModeChange("none");
        return;
      }
      if (value !== "replace" && value !== "version") return;
      if (manageLock.locked) {
        manageLock.guard(() => onUpdateModeChange(value));
        return;
      }
      onUpdateModeChange(value);
    },
    [manageLock, onUpdateModeChange],
  );

  const handleDeleteChange = useCallback(
    (next: boolean) => {
      // No plan-lock wrapper means no gating; set directly.
      if (manageToggle.onCheckedChange) {
        manageToggle.onCheckedChange(next, onDeleteEnabledChange);
      } else {
        onDeleteEnabledChange(next);
      }
    },
    [manageToggle, onDeleteEnabledChange],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-1.5 text-sm font-medium">
            {t`Update files`}
            {manageLock.locked ? (
              <PowerIcon className="text-primary size-3.5 shrink-0" />
            ) : null}
          </div>
          <div className="text-muted-foreground text-xs">
            {t`Replace overwrites the file; version adds a new version of the same file and keeps the name. Choose one.`}
          </div>
        </div>
        <DropdownSelect
          value={updateMode}
          placeholder={t`Not allowed`}
          disabled={disabled || manageToggle.disabled}
          showSearch={false}
          matchTriggerWidth={false}
          contentAlign="end"
          triggerClassName="w-auto max-w-none shrink-0"
          options={updateOptions}
          onValueChange={handleUpdateChange}
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <label
          htmlFor={`${idPrefix}-delete-upload-toggle`}
          className="flex flex-col gap-0.5"
        >
          <div className="flex items-center gap-1.5 text-sm font-medium">
            {t`Allow deleting uploads`}
            {manageLock.locked ? (
              <PowerIcon className="text-primary size-3.5 shrink-0" />
            ) : null}
          </div>
          <div className="text-muted-foreground text-xs">
            {t`Uploaders can remove files they uploaded. Deleted files move to trash in your workspace.`}
          </div>
        </label>
        <Switch
          id={`${idPrefix}-delete-upload-toggle`}
          checked={deleteEnabled}
          disabled={disabled || manageToggle.disabled}
          thumbIcon={manageToggle.thumbIcon}
          onCheckedChange={handleDeleteChange}
        />
      </div>
    </div>
  );
});
