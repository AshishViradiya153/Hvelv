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

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import type { Tag } from "@/features/tags/hooks/useTags";

import { TagColorPicker } from "./TagColorPicker";

interface TagManageDialogsProps {
  selectedTag: Tag | null;
  isDeleteOpen: boolean;
  isEditOpen: boolean;
  isPending?: boolean | undefined;
  editName: string;
  editColor: string | undefined;
  onDeleteDialogOpenChange: (open: boolean) => void;
  onEditDialogOpenChange: (open: boolean) => void;
  onEditNameChange: (name: string) => void;
  onEditColorChange: (color: string | undefined) => void;
  onConfirmDelete: () => void;
  onConfirmEdit: () => void;
  onCancelDelete: () => void;
  onCancelEdit: () => void;
}

export function TagManageDialogs({
  selectedTag,
  isDeleteOpen,
  isEditOpen,
  isPending = false,
  editName,
  editColor,
  onDeleteDialogOpenChange,
  onEditDialogOpenChange,
  onEditNameChange,
  onEditColorChange,
  onConfirmDelete,
  onConfirmEdit,
  onCancelDelete,
  onCancelEdit,
}: TagManageDialogsProps) {
  const { t } = useLingui();
  const selectedTagName = selectedTag?.name ?? "";

  return (
    <>
      <Dialog open={isDeleteOpen} onOpenChange={onDeleteDialogOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Delete Tag</Trans>
            </DialogTitle>
          </DialogHeader>
          <DialogSection>
            <DialogDescription className="text-muted-foreground">
              <Trans>
                Are you sure you want to delete the tag &ldquo;{selectedTagName}
                &rdquo;? This will remove it from every document, folder, data
                room, link, contact, group and preset using it. This action
                cannot be undone.
              </Trans>
            </DialogDescription>
          </DialogSection>
          <DialogConfirmFooter
            onCancel={onCancelDelete}
            onConfirm={onConfirmDelete}
            isBusy={isPending}
            confirmText={t`Delete`}
            busyText={t`Deleting`}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOpen} onOpenChange={onEditDialogOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Edit Tag</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>Update tag name and color.</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-tag-name" className="text-sm font-medium">
                <Trans>Tag Name</Trans>
              </label>
              <Input
                id="edit-tag-name"
                maxLength={255}
                value={editName}
                onChange={(e) => onEditNameChange(e.target.value)}
                placeholder={t`e.g., Important, Review`}
                disabled={isPending}
              />
            </div>
            <fieldset className="space-y-2 border-0 p-0">
              <legend className="text-sm font-medium">
                <Trans>Color (Optional)</Trans>
              </legend>
              <TagColorPicker
                value={editColor ?? null}
                onValueChange={(value) => onEditColorChange(value ?? undefined)}
              />
            </fieldset>
          </DialogSection>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={onCancelEdit}
              disabled={isPending}
              text={t`Cancel`}
            />
            <Button
              onClick={onConfirmEdit}
              disabled={isPending}
              loading={isPending}
              text={isPending ? t`Saving` : t`Save changes`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
