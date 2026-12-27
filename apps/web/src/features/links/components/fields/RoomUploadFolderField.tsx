"use client";

import { useLingui } from "@lingui/react/macro";

import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Label } from "@hvelv/ui/components/label";

import {
  normalizeFolderId,
  roomFolderIdFromPicker,
  type FolderLabelRow,
} from "@/features/sharing";

import { FolderPickerMenu } from "./FolderPickerMenu";

interface FolderPickerFieldProps {
  label: string;
  info: string;
  value: string | null;
  onChange: (id: string | null) => void;
  folders: ReadonlyArray<FolderLabelRow>;
  rootLabel: string;
  disabled?: boolean | undefined;
}

export function FolderPickerField({
  label,
  info,
  value,
  onChange,
  folders,
  rootLabel,
  disabled,
}: FolderPickerFieldProps) {
  const { t } = useLingui();

  return (
    <div className="grid w-full gap-2">
      <div className="flex items-center gap-1.5">
        <Label>{label}</Label>
        <InfoIcon size={14} content={info} />
      </div>
      <FolderPickerMenu
        value={value}
        onChange={onChange}
        folders={folders}
        rootLabel={rootLabel}
        disabled={disabled}
        ariaLabel={t`Select folder`}
      />
    </div>
  );
}

interface RoomUploadFolderFieldProps {
  folderId: string;
  onFolderIdChange: (id: string) => void;
  folders: ReadonlyArray<FolderLabelRow>;
  disabled?: boolean | undefined;
}

export function RoomUploadFolderField({
  folderId,
  onFolderIdChange,
  folders,
  disabled,
}: RoomUploadFolderFieldProps) {
  const { t } = useLingui();

  return (
    <FolderPickerField
      label={t`Folder (optional)`}
      info={t`Optional subfolder inside this data room. Choose data room root to place uploads at the top level of the room.`}
      value={normalizeFolderId(folderId)}
      onChange={(id) => onFolderIdChange(roomFolderIdFromPicker(id))}
      folders={folders}
      rootLabel={t`Data room (root)`}
      disabled={disabled}
    />
  );
}
