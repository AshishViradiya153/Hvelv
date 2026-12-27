"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { FileCsv, FolderPlus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { ActionSplitButton } from "@/components/common/ActionSplitButton";
import { RichMenuItem } from "@/components/common/RichMenuItem";
import { PowerIcon, usePlanResourceGate } from "@/features/billing";
import { ImportCsvModal, useImportCsv } from "@/features/content";
import { useFolderTree } from "@/features/folders/components/manager/tree/Context";
import useOrgFolderCount from "@/features/folders/hooks/useOrgFolderCount";
import { useOrganization } from "@/features/organization";
import type { ContentFilter } from "@/lib/constants";
import { refreshFolders } from "@/lib/query/refreshFolders";

import { CreateFolderDialog } from "./CreateFolderDialog";

interface CreateFolderButtonProps {
  organizationSlug: string;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  onSuccess?:
    | ((data?: { id: string; name: string; parentId: string | null }) => void)
    | undefined;
  size?: "default" | "sm" | "lg" | "icon" | undefined;
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | "destructive"
    | undefined;
  children?: React.ReactNode | undefined;
  tooltip?: string | undefined;
  ariaLabel?: string | undefined;
  showImportCsv?: boolean | undefined;
}

export const CreateFolderButton = ({
  organizationSlug,
  parentFolderId = null,
  activeFilter = "organization",
  dataRoomId,
  space = "library",
  onSuccess,
  size = "icon",
  variant = "outline",
  children,
  tooltip,
  ariaLabel,
  showImportCsv = true,
}: CreateFolderButtonProps) => {
  const importCsvEnabled = showImportCsv;
  const { t } = useLingui();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const orgLimit = !dataRoomId;
  const { organization } = useOrganization({
    organizationSlug,
    enabled: orgLimit,
  });
  const { count, isPending: countIsPending } = useOrgFolderCount({
    organizationSlug,
    organizationId: organization?.id,
    enabled: orgLimit,
  });

  const { guard, dataReady, atCapacity, LimitDialog } = usePlanResourceGate({
    organizationSlug,
    resource: "folders",
    count,
    countIsPending,
    enabled: orgLimit,
  });

  const treeContext = useFolderTree();

  const handleCsvSuccess = useCallback(async () => {
    await refreshFolders({
      orgSlug: organizationSlug,
      isDataroom: Boolean(dataRoomId),
      roomId: dataRoomId,
      treeRef: treeContext?.treeRef,
      folderIds: parentFolderId != null ? [parentFolderId] : undefined,
    });
    onSuccess?.();
  }, [
    dataRoomId,
    onSuccess,
    organizationSlug,
    parentFolderId,
    treeContext?.treeRef,
  ]);

  const importCsv = useImportCsv({
    organizationSlug,
    dataRoomId,
    activeFilter,
    parentFolderId,
    space,
    onSuccess: handleCsvSuccess,
  });

  const handleOpenDialog = useCallback(() => {
    guard(() => setIsDialogOpen(true));
  }, [guard]);

  const handleCloseDialog = useCallback(() => {
    setIsDialogOpen(false);
  }, []);

  const primaryDisabled = orgLimit && !dataReady;

  useKeyboardShortcut("f", handleOpenDialog, {
    priority: 1,
  });

  useKeyboardShortcut("i", importCsv.openModal, {
    priority: 1,
    enabled: importCsvEnabled && !primaryDisabled,
  });

  return (
    <>
      <ActionSplitButton
        variant={variant}
        size={size}
        disabled={primaryDisabled}
        showMenu={importCsvEnabled}
        menuAriaLabel={t`More create folder options`}
        primary={{
          onClick: handleOpenDialog,
          icon: !children ? (
            atCapacity ? (
              <PowerIcon className="h-4 w-4" />
            ) : (
              <FolderPlus className="h-4 w-4" />
            )
          ) : undefined,
          text: children,
          tooltip,
          "aria-label": ariaLabel ?? (!children ? tooltip : undefined),
          shortcut: (
            <KbdGroup>
              <Kbd>F</Kbd>
            </KbdGroup>
          ),
        }}
        menuContent={
          <>
            <RichMenuItem
              icon={<FileCsv />}
              title={t`Import from CSV`}
              description={t`Create folder structure from a spreadsheet`}
              onSelect={importCsv.openModal}
              right={<Kbd>I</Kbd>}
            />
          </>
        }
      />

      <CreateFolderDialog
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        onSuccess={onSuccess}
        organizationSlug={organizationSlug}
        parentFolderId={parentFolderId}
        activeFilter={activeFilter}
        dataRoomId={dataRoomId}
        space={space}
      />
      <ImportCsvModal csv={importCsv} />
      {LimitDialog}
    </>
  );
};
