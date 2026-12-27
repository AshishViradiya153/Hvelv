"use client";

import { useLingui } from "@lingui/react/macro";

import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { TextareaField } from "@/components/common/forms/TextareaField";
import {
  FolderUploadRow,
  ManageSubmissionsRows,
} from "@/features/links/components/bulk/UploadCapabilitiesFields";
import { LinkSectionField } from "@/features/links/components/fields/LinkSectionField";
import { RoomUploadFolderField } from "@/features/links/components/fields/RoomUploadFolderField";
import { useCollectManage } from "@/features/links/components/hooks/useCollectManage";
import { useLinkSectionAttachment } from "@/features/links/components/hooks/useLinkSections";
import { useRoomUploadFolder } from "@/features/links/components/hooks/useRoomFolders";
import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";

type CollectToggle = {
  disabled: boolean;
  thumbIcon?: React.ReactNode;
};

type LinkDataroomFieldsProps = {
  control: import("react-hook-form").Control<LinkValues>;
  hideTitle: boolean;
  effectiveViewerUpload: boolean;
  isBusy: boolean;
  collectToggle: CollectToggle;
  onViewerUploadChange: (value: boolean) => void;
  viewerUploadFolder: string;
  onViewerUploadFolderChange: (id: string) => void;
  viewerFolders: ReturnType<typeof useRoomUploadFolder>["folders"];
  collectLocked: boolean;
  fileRequestFolderUpload: boolean;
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
  sectionOptions: ReturnType<typeof useLinkSectionAttachment>["options"];
  totalSections: number;
  boardSectionIds: string[];
  onBoardSectionIdsChange: ReturnType<
    typeof useLinkSectionAttachment
  >["setSectionIds"];
  onCreateSection: ReturnType<typeof useLinkSectionAttachment>["createSection"];
  sectionsLoading: boolean;
  sectionsError: string | null;
};

export function LinkDataroomFields({
  control,
  hideTitle,
  effectiveViewerUpload,
  isBusy,
  collectToggle,
  onViewerUploadChange,
  viewerUploadFolder,
  onViewerUploadFolderChange,
  viewerFolders,
  collectLocked,
  fileRequestFolderUpload,
  onFolderUploadChange,
  effectiveUpdateMode,
  onUpdateModeChange,
  effectiveDeleteEnabled,
  onDeleteEnabledChange,
  managedUploadsLock,
  manageToggle,
  sectionOptions,
  totalSections,
  boardSectionIds,
  onBoardSectionIdsChange,
  onCreateSection,
  sectionsLoading,
  sectionsError,
}: LinkDataroomFieldsProps) {
  const { t } = useLingui();

  return (
    <>
      <FormGroup
        title={t`Viewer uploads`}
        description={t`Let people with this link upload files into this data room.`}
        hideTitle={hideTitle}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="dr-viewer-upload" className="text-sm">
                {t`Allow document upload`}
              </Label>
              <InfoIcon
                size={14}
                content={t`When on, viewers see an Upload button. Choose where files go in this data room using the folder control below.`}
              />
            </div>
            <p className="text-muted-foreground sr-only text-xs">
              {t`Requires email protection and authentication so uploaders verify ownership.`}
            </p>
          </div>
          <Switch
            id="dr-viewer-upload"
            checked={effectiveViewerUpload}
            disabled={isBusy || collectToggle.disabled}
            thumbIcon={collectToggle.thumbIcon}
            onCheckedChange={onViewerUploadChange}
          />
        </div>
        {effectiveViewerUpload ? (
          <div className="flex flex-col gap-4">
            <TextareaField<LinkValues>
              control={control}
              name="description"
              label={t`Description`}
              placeholder={t`e.g., Upload your Q1 invoices and receipts here.`}
              description={t`Shown to recipients on the upload page`}
              rows={3}
              disabled={isBusy}
            />
            <RoomUploadFolderField
              folderId={viewerUploadFolder}
              onFolderIdChange={onViewerUploadFolderChange}
              folders={viewerFolders}
              disabled={isBusy || collectLocked}
            />
            <FolderUploadRow
              id="dr-folder-upload-toggle"
              checked={fileRequestFolderUpload}
              onCheckedChange={onFolderUploadChange}
              disabled={isBusy}
            />
            <ManageSubmissionsRows
              idPrefix="dr"
              updateMode={effectiveUpdateMode}
              onUpdateModeChange={onUpdateModeChange}
              deleteEnabled={effectiveDeleteEnabled}
              onDeleteEnabledChange={onDeleteEnabledChange}
              disabled={isBusy}
              manageLock={managedUploadsLock}
              manageToggle={manageToggle}
            />
          </div>
        ) : null}
      </FormGroup>

      <FormGroup
        title={t`Viewer tasks`}
        description={t`Connect board sections so viewers get a Tasks tab.`}
        hideTitle={hideTitle}
      >
        <LinkSectionField
          options={sectionOptions}
          totalSections={totalSections}
          value={boardSectionIds}
          onChange={onBoardSectionIdsChange}
          onCreateSection={onCreateSection}
          disabled={isBusy}
          loading={sectionsLoading}
          loadError={sectionsError}
        />
      </FormGroup>
    </>
  );
}
