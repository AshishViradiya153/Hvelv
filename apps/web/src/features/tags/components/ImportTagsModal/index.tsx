"use client";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { cn } from "@hvelv/ui/lib/utils";

import { TagImportReview } from "./TagImportReview";
import { TagImportUploadZone } from "./TagImportUploadZone";
import { useImportTags, type ImportTagsSummary } from "./useImportTags";

interface ImportTagsModalProps {
  organizationSlug: string;
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: ((summary: ImportTagsSummary) => void) | undefined;
}

export function ImportTagsModal({
  organizationSlug,
  organizationId,
  open,
  onOpenChange,
  onSuccess,
}: ImportTagsModalProps) {
  const { t } = useLingui();
  const {
    phase,
    dragging,
    setDragging,
    parsing,
    fileName,
    tags,
    errors,
    existingMatches,
    reviewIssues,
    submitError,
    pending,
    maxTags,
    inputRef,
    onFile,
    onDownloadTemplate,
    reset,
    closeModal,
    onCreate,
    removeTag,
    updateTag,
    addTag,
    newTagKeys,
  } = useImportTags({
    organizationSlug,
    organizationId,
    onClose: () => onOpenChange(false),
    onSuccess,
  });

  const isCreating = phase === "creating";
  const isBusy = pending || parsing || isCreating;
  const tagCount = tags?.length ?? 0;
  const createLabel = t`Create ${plural(tagCount, { one: "# tag", other: "# tags" })}`;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    // Block only mid-create; closing while parsing just abandons the read.
    if (pending || isCreating) return;
    closeModal();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        size="large"
        className={cn(
          "flex flex-col overflow-hidden p-0",
          (phase === "review" || isCreating) && "max-h-[min(90dvh,42rem)]",
        )}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            <Trans>Import Tags</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Upload an Excel or CSV file to create tags in one step.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        {phase === "upload" ? (
          <TagImportUploadZone
            inputRef={inputRef}
            parsing={parsing}
            dragging={dragging}
            fileName={fileName}
            errors={errors}
            maxTags={maxTags}
            onDraggingChange={setDragging}
            onFile={onFile}
            onDownloadTemplate={onDownloadTemplate}
          />
        ) : null}

        {(phase === "review" || isCreating) && tags ? (
          <TagImportReview
            fileName={fileName}
            tags={tags}
            existingMatches={existingMatches}
            reviewIssues={reviewIssues}
            submitError={submitError}
            disabled={isCreating}
            newTagKeys={newTagKeys}
            canAdd={tagCount < maxTags}
            onUpdate={updateTag}
            onRemove={removeTag}
            onAdd={addTag}
          />
        ) : null}

        <DialogFooter className="shrink-0">
          {phase === "upload" ? (
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={closeModal}
              text={t`Cancel`}
            />
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={reset}
                text={t`Choose another file`}
              />
              <div className="flex-1" />
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={closeModal}
                text={t`Cancel`}
              />
              <Button
                type="button"
                disabled={isBusy || tagCount === 0 || reviewIssues.length > 0}
                loading={isCreating}
                onClick={onCreate}
                text={isCreating ? t`Creating` : createLabel}
              />
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
