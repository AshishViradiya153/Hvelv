"use client";

import { useLingui } from "@lingui/react/macro";

import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Label } from "@hvelv/ui/components/label";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { FormGroup } from "@/components/common/forms/FormGroup";
import type {
  FileRequestDestinationMode,
  FolderLabelRow,
} from "@/features/sharing";
import type { FolderTreeNode } from "@/lib/types/folderTree";

import {
  FolderPickerField,
  RoomUploadFolderField,
} from "./RoomUploadFolderField";

interface FileRequestDestinationProps {
  destinationMode: FileRequestDestinationMode;
  onDestinationModeChange: (mode: FileRequestDestinationMode) => void;
  orgFolderId: string | null;
  onOrgFolderIdChange: (id: string | null) => void;
  orgFolderTree: FolderTreeNode[];
  datarooms: { id: string; name: string }[];
  selectedDataRoomId: string | null;
  onSelectedDataRoomIdChange: (id: string | null) => void;
  dataRoomFolderId: string;
  onDrFolderIdChange: (id: string) => void;
  dataRoomFolders: FolderLabelRow[];
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
}

export function FileRequestDestination({
  destinationMode,
  onDestinationModeChange,
  orgFolderId,
  onOrgFolderIdChange,
  orgFolderTree,
  datarooms,
  selectedDataRoomId,
  onSelectedDataRoomIdChange,
  dataRoomFolderId,
  onDrFolderIdChange,
  dataRoomFolders,
  disabled,
  hideTitle = false,
}: FileRequestDestinationProps) {
  const { t } = useLingui();

  return (
    <FormGroup
      title={t`Where uploads are stored`}
      description={t`Choose All documents or a data room folder. This only affects incoming files, not other link types.`}
      hideTitle={hideTitle}
    >
      <div className="grid w-full gap-2">
        <div className="flex items-center gap-1.5">
          <Label htmlFor="fr-dest">{t`Destination`}</Label>
          <InfoIcon
            size={14}
            content={t`All documents saves uploads to your library. Data room saves them inside a specific room you choose next.`}
          />
        </div>
        <DropdownSelect
          value={destinationMode}
          placeholder={t`Select destination`}
          disabled={disabled}
          options={[
            { value: "all_documents", label: t`All documents` },
            { value: "dataroom", label: t`Data room` },
          ]}
          onValueChange={(v) => {
            if (!v) return;
            onDestinationModeChange(v as FileRequestDestinationMode);
          }}
        />
      </div>

      {destinationMode === "all_documents" ? (
        <FolderPickerField
          label={t`Folder (optional)`}
          info={t`Pick a folder under All documents, or leave root to store uploads at the library root.`}
          value={orgFolderId}
          onChange={onOrgFolderIdChange}
          folders={orgFolderTree}
          rootLabel={t`All documents (root)`}
          disabled={disabled}
        />
      ) : (
        <>
          <div className="grid w-full gap-2">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="fr-dr">{t`Data room`}</Label>
              <InfoIcon
                size={14}
                content={t`Choose which data room receives uploads. Create rooms from Data rooms in the sidebar if you do not see one here.`}
              />
            </div>
            <DropdownSelect
              value={selectedDataRoomId ?? ""}
              disabled={disabled}
              placeholder={t`Choose a data room`}
              options={
                datarooms.length === 0
                  ? [
                      {
                        value: "__none__",
                        label: t`No active data rooms yet`,
                        disabled: true,
                      },
                    ]
                  : datarooms.map((d) => ({
                      value: d.id,
                      label: d.name,
                      keywords: [d.name, d.id],
                    }))
              }
              onValueChange={(v) => onSelectedDataRoomIdChange(!v ? null : v)}
            />
            {datarooms.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                {t`No active data rooms yet. Create one under Data rooms first.`}
              </p>
            ) : null}
          </div>
          {selectedDataRoomId ? (
            <RoomUploadFolderField
              folderId={dataRoomFolderId}
              onFolderIdChange={onDrFolderIdChange}
              folders={dataRoomFolders}
              disabled={disabled}
            />
          ) : null}
        </>
      )}
    </FormGroup>
  );
}
