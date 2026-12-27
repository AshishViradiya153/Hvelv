"use client";

import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";

import { RenameItemDialog } from "@/components/common/RenameItemDialog";
import { patchLibraryNode, patchRoomNode } from "@/features/content";
import { renameFolderSchema } from "@/lib/validation/folderValidation";

interface RenameFolderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  folderId: string | null;
  folderName: string;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  onSuccess?: ((newName: string) => void) | undefined;
}

export function RenameFolderDialog({
  isOpen,
  onClose,
  folderId,
  folderName,

  dataRoomId,
  space = "library",
  onSuccess,
}: RenameFolderDialogProps) {
  const { t } = useLingui();

  const folderResolver = useMemo(() => zodResolver(renameFolderSchema), []);

  return (
    <RenameItemDialog
      isOpen={isOpen}
      onClose={onClose}
      defaultName={folderName}
      resolver={folderResolver}
      title={t`Rename Folder`}
      label={t`Folder Name`}
      placeholder={t`Enter folder name`}
      submitButtonText={t`Rename Folder`}
      itemType="folder"
      itemLabel={t`folder`}
      onSubmit={async ({ name }) => {
        if (!folderId) {
          return { success: false, error: t`No folder selected` };
        }
        const result = dataRoomId
          ? await patchRoomNode({
              dataRoomId,
              nodeId: folderId,
              name,
            })
          : await patchLibraryNode({
              nodeId: folderId,
              name,
              space: space === "personal" ? "personal" : undefined,
            });
        if (!result.success) {
          return { success: false, error: result.error };
        }
        return { success: true, data: { id: folderId, name } };
      }}
      onSuccess={(data) => onSuccess?.(data?.name ?? folderName)}
    />
  );
}
