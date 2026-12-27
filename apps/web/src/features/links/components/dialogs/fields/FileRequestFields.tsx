"use client";

import { useLingui } from "@lingui/react/macro";

import { FormGroup } from "@/components/common/forms/FormGroup";
import {
  FolderUploadRow,
  ManageSubmissionsRows,
} from "@/features/links/components/bulk/UploadCapabilitiesFields";
import { FileRequestDestination } from "@/features/links/components/fields/FileRequestTargetSection";
import { useCollectManage } from "@/features/links/components/hooks/useCollectManage";
import { useFileRequestDestination } from "@/features/links/components/hooks/useFileRequestDestination";

type FileRequestFieldsProps = {
  destination: ReturnType<typeof useFileRequestDestination>;
  isBusy: boolean;
  hideTitle: boolean;
  folderUpload: boolean;
  onFolderUploadChange: (value: boolean) => void;
  effectiveUpdateMode: Parameters<
    typeof ManageSubmissionsRows
  >[0]["updateMode"];
  onUpdateModeChange: ReturnType<typeof useCollectManage>["setUpdateMode"];
  effectiveDeleteEnabled: boolean;
  onDeleteEnabledChange: ReturnType<
    typeof useCollectManage
  >["setDeleteEnabled"];
  managedUploadsLock: Parameters<typeof ManageSubmissionsRows>[0]["manageLock"];
  manageToggle: Parameters<typeof ManageSubmissionsRows>[0]["manageToggle"];
};

export function FileRequestFields({
  destination,
  isBusy,
  hideTitle,
  folderUpload,
  onFolderUploadChange,
  effectiveUpdateMode,
  onUpdateModeChange,
  effectiveDeleteEnabled,
  onDeleteEnabledChange,
  managedUploadsLock,
  manageToggle,
}: FileRequestFieldsProps) {
  const { t } = useLingui();

  return (
    <>
      <FileRequestDestination
        destinationMode={destination.mode}
        onDestinationModeChange={destination.onModeChange}
        orgFolderId={destination.orgFolderId}
        onOrgFolderIdChange={destination.onOrgFolderIdChange}
        orgFolderTree={destination.orgFolders}
        datarooms={destination.datarooms}
        selectedDataRoomId={destination.dataRoomId}
        onSelectedDataRoomIdChange={destination.onDataRoomChange}
        dataRoomFolderId={destination.dataRoomFolderId}
        onDrFolderIdChange={destination.onDrFolderIdChange}
        dataRoomFolders={destination.dataRoomFolders}
        disabled={isBusy}
        hideTitle={hideTitle}
      />

      <FormGroup
        title={t`Folder uploads`}
        description={t`If enabled, viewers can upload folders (nested paths) and we’ll create folders automatically.`}
        hideTitle={hideTitle}
      >
        <FolderUploadRow
          id="collect-folder-upload-toggle"
          checked={folderUpload}
          onCheckedChange={onFolderUploadChange}
          disabled={isBusy}
        />
      </FormGroup>

      <FormGroup
        title={t`Manage submissions`}
        description={t`Enabling replace, version, or delete requires email authentication so uploaders verify ownership.`}
        hideTitle={hideTitle}
      >
        <ManageSubmissionsRows
          idPrefix="collect"
          updateMode={effectiveUpdateMode}
          onUpdateModeChange={onUpdateModeChange}
          deleteEnabled={effectiveDeleteEnabled}
          onDeleteEnabledChange={onDeleteEnabledChange}
          disabled={isBusy}
          manageLock={managedUploadsLock}
          manageToggle={manageToggle}
        />
      </FormGroup>
    </>
  );
}
