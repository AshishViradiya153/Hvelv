"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DialogFooter } from "@hvelv/ui/components/dialog";

import { CreateFolderSubmitButton } from "./CreateFolderDialog/CreateFolderSubmitButton";

interface FolderStructureFooterProps {
  isBusy: boolean;
  folderCount: number;
  sectionCount?: number | undefined;
  reviewErrorsCount: number;
  createLabel: string;
  resetLabel?: string | undefined;
  showCreate?: boolean | undefined;
  onCancel: () => void;
  onReset?: (() => void) | undefined;
  onCreate: () => void;
}

export function FolderStructureFooter({
  isBusy,
  folderCount,
  sectionCount = 0,
  reviewErrorsCount,
  createLabel,
  resetLabel,
  showCreate = true,
  onCancel,
  onReset,
  onCreate,
}: FolderStructureFooterProps) {
  const { t } = useLingui();

  return (
    <DialogFooter className="shrink-0">
      {!showCreate ? (
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={onCancel}
          text={t`Cancel`}
        />
      ) : (
        <>
          {resetLabel ? (
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={onReset}
              text={resetLabel}
            />
          ) : null}
          <div className="flex-1" />
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={onCancel}
            text={t`Cancel`}
          />
          <CreateFolderSubmitButton
            isPending={isBusy}
            disabled={folderCount + sectionCount === 0 || reviewErrorsCount > 0}
            createLabel={createLabel}
            creatingLabel={t`Creating`}
            onClick={onCreate}
          />
        </>
      )}
    </DialogFooter>
  );
}
