"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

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

import { FOLDER_NAME_MAX } from "@/features/sharing";

type ViewerCreateFolderProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateFolder: (name: string) => Promise<boolean> | boolean | void;
  creatingFolder?: boolean | undefined;
  currentFolderName?: string | null | undefined;
};

export function ViewerCreateFolderDialog({
  open,
  onOpenChange,
  onCreateFolder,
  creatingFolder = false,
  currentFolderName,
}: ViewerCreateFolderProps) {
  const { t } = useLingui();
  const [draft, setDraft] = React.useState("");

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setDraft("");
  }

  const trimmed = draft.trim();
  const disabled = !trimmed || creatingFolder;

  const confirm = async () => {
    const name = draft.trim().slice(0, FOLDER_NAME_MAX);
    if (!name || creatingFolder) return;
    const result = await onCreateFolder(name);
    if (result === false) return;
    onOpenChange(false);
  };

  const placeholder = currentFolderName
    ? t`New folder in ${currentFolderName}…`
    : t`New folder name…`;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && creatingFolder) return;
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Create Folder`}</DialogTitle>
          <DialogDescription>
            {currentFolderName
              ? t`Create a folder inside ${currentFolderName}.`
              : t`Create a folder to organize your uploads.`}
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <div className="space-y-2">
            <Label htmlFor="viewer-create-folder-name">{t`Folder name`}</Label>
            <Input
              id="viewer-create-folder-name"
              autoFocus
              autoComplete="off"
              value={draft}
              maxLength={FOLDER_NAME_MAX}
              disabled={creatingFolder}
              onChange={(e) =>
                setDraft(e.target.value.slice(0, FOLDER_NAME_MAX))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void confirm();
                }
              }}
              placeholder={placeholder}
            />
          </div>
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={creatingFolder}
            onClick={() => onOpenChange(false)}
            text={t`Cancel`}
          />
          <Button
            type="button"
            loading={creatingFolder}
            disabled={disabled}
            onClick={() => void confirm()}
            text={t`Create Folder`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
