"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import {
  MoveToFolderDialog,
  type MoveToFolderCreateResult,
} from "@/features/folders";
import {
  fileExt,
  FOLDER_NAME_MAX,
  type MyUploadRow,
  type ViewerFolderRow,
} from "@/features/sharing";

export function Dialogs({
  deleteTarget,
  renameTarget,
  renameDraft,
  deleting,
  renaming,
  setDeleteTarget,
  setRenameTarget,
  setRenameDraft,
  confirmDelete,
  confirmRename,
  moveTarget,
  moveFolders,
  moveFoldersLoading,
  moveFoldersError,
  setMoveTarget,
  confirmMove,
  onCreateFolderForMove,
  folderRenameTarget,
  folderRenameDraft,
  folderRenaming,
  setFolderRenameTarget,
  setFolderRenameDraft,
  confirmFolderRename,
  folderDeleteTarget,
  folderDeleting,
  setFolderDeleteTarget,
  confirmFolderDelete,
}: {
  deleteTarget: MyUploadRow | null;
  renameTarget: MyUploadRow | null;
  renameDraft: string;
  deleting: boolean;
  renaming: boolean;
  setDeleteTarget: (target: MyUploadRow | null) => void;
  setRenameTarget: (target: MyUploadRow | null) => void;
  setRenameDraft: (draft: string) => void;
  confirmDelete: () => Promise<boolean | void>;
  confirmRename: () => Promise<void>;
  moveTarget: MyUploadRow | null;
  moveFolders: ViewerFolderRow[];
  moveFoldersLoading?: boolean | undefined;
  moveFoldersError?: boolean | undefined;
  setMoveTarget: (target: MyUploadRow | null) => void;
  confirmMove: (
    targetParentId: string | null,
  ) => Promise<{ success: boolean; error?: string | undefined }>;
  onCreateFolderForMove?:
    | ((
        name: string,
        parentId: string | null,
      ) => Promise<MoveToFolderCreateResult>)
    | undefined;
  folderRenameTarget: ViewerFolderRow | null;
  folderRenameDraft: string;
  folderRenaming: boolean;
  setFolderRenameTarget: (folder: ViewerFolderRow | null) => void;
  setFolderRenameDraft: (draft: string) => void;
  confirmFolderRename: () => Promise<void>;
  folderDeleteTarget: ViewerFolderRow | null;
  folderDeleting: boolean;
  setFolderDeleteTarget: (folder: ViewerFolderRow | null) => void;
  confirmFolderDelete: () => Promise<boolean | void>;
}) {
  const { t } = useLingui();

  const deleteName = deleteTarget?.name;
  const folderDeleteName = folderDeleteTarget?.name;

  return (
    <>
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <Trans>Remove this file?</Trans>
            </DialogTitle>
            <DialogDescription>
              {deleteName ? (
                <Trans>Remove “{deleteName}” from your uploads?</Trans>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogConfirmFooter
            onCancel={() => setDeleteTarget(null)}
            onConfirm={() => void confirmDelete()}
            isBusy={deleting}
            confirmText={t`Remove`}
            busyText={t`Removing`}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open && !renaming) setRenameTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>File name</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>Update the file name.</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection>
            <div className="space-y-2">
              <Label htmlFor="collect-rename-name">
                <Trans>File name</Trans>
              </Label>
              <div className="flex">
                <Input
                  id="collect-rename-name"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  autoComplete="off"
                  disabled={renaming}
                  className={
                    renameTarget && fileExt(renameTarget.name)
                      ? "flex-1 rounded-r-none"
                      : "flex-1"
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void confirmRename();
                    }
                  }}
                />
                {renameTarget && fileExt(renameTarget.name) ? (
                  <div className="bg-muted border-border text-muted-foreground flex items-center rounded-r-md border border-l-0 px-3 py-1.5 text-sm">
                    {/* Extension locked - use replace to change file type. */}
                    {fileExt(renameTarget.name)}
                  </div>
                ) : null}
              </div>
            </div>
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={renaming}
              onClick={() => setRenameTarget(null)}
              text={t`Cancel`}
            />
            <Button
              type="button"
              disabled={renaming || !renameDraft.trim()}
              loading={renaming}
              onClick={() => void confirmRename()}
              text={t`Save`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MoveToFolderDialog
        isOpen={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        onConfirm={confirmMove}
        onCreateFolder={onCreateFolderForMove}
        folders={moveFolders}
        rootLabel={t`Files`}
        treeLoading={moveFoldersLoading}
        treeError={moveFoldersError}
        items={{
          documents: moveTarget
            ? [{ id: moveTarget.documentId, name: moveTarget.name }]
            : [],
        }}
      />

      <Dialog
        open={Boolean(folderRenameTarget)}
        onOpenChange={(open) => {
          if (!open && !folderRenaming) setFolderRenameTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Rename folder</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>Update the folder name.</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection>
            <div className="space-y-2">
              <Label htmlFor="collect-folder-rename">
                <Trans>Folder name</Trans>
              </Label>
              <Input
                id="collect-folder-rename"
                value={folderRenameDraft}
                onChange={(e) =>
                  setFolderRenameDraft(e.target.value.slice(0, FOLDER_NAME_MAX))
                }
                autoComplete="off"
                disabled={folderRenaming}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void confirmFolderRename();
                  }
                }}
              />
            </div>
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={folderRenaming}
              onClick={() => setFolderRenameTarget(null)}
              text={t`Cancel`}
            />
            <Button
              type="button"
              disabled={folderRenaming || !folderRenameDraft.trim()}
              loading={folderRenaming}
              onClick={() => void confirmFolderRename()}
              text={t`Save`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(folderDeleteTarget)}
        onOpenChange={(open) => {
          if (!open && !folderDeleting) setFolderDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <Trans>Remove this folder?</Trans>
            </DialogTitle>
            <DialogDescription>
              {folderDeleteName ? (
                <Trans>
                  Remove “{folderDeleteName}”? The folder must be empty.
                </Trans>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogConfirmFooter
            onCancel={() => setFolderDeleteTarget(null)}
            onConfirm={() => void confirmFolderDelete()}
            isBusy={folderDeleting}
            confirmText={t`Remove`}
            busyText={t`Removing`}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
