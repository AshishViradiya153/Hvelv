"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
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
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";

import type { TagOption } from "../hooks/useTagOptions";

interface AssignTagsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (tagIds: string[]) => Promise<void>;
  tagOptions: TagOption[];
  currentTagIds: string[];
  title?: string | undefined;
  description?: string | undefined;
  loading?: boolean | undefined;
  onCreateTag?: ((name: string) => Promise<TagOption | null>) | undefined;
}

export function AssignTagsDialog({
  isOpen,
  onClose,
  onConfirm,
  tagOptions,
  currentTagIds,
  title,
  description,
  loading = false,
  onCreateTag,
}: AssignTagsDialogProps) {
  const { t } = useLingui();
  const currentTagKey = currentTagIds.join(",");
  const [draft, setDraft] = useState<{ key: string; ids: string[] } | null>(
    null,
  );
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const handleCreatingChange = useCallback((creating: boolean) => {
    setIsCreatingTag(creating);
  }, []);

  // Hosts close by prop without onOpenChange: reset draft on toggle.
  // (Render-adjust: state resets when a prop changes, not in an effect.)
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    setDraft(null);
    // A force-close mid-create unmounts the picker before it can report
    // completion; never strand the disabled state into the next open.
    setIsCreatingTag(false);
  }

  const selectedTagIds =
    draft?.key === currentTagKey ? draft.ids : currentTagIds;
  const selectedCount = selectedTagIds.length;
  const tagLimit = MAX_TAGS_PER_ENTITY;
  const atTagLimit = selectedCount >= tagLimit;
  const resolvedTitle = title ?? t`Assign tags`;
  const resolvedDescription = description ?? t`Select tags to assign.`;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        // Esc/X/overlay must not strand an in-flight inline create or save.
        if (!nextOpen && !isCreatingTag && !loading) {
          setDraft(null);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{resolvedTitle}</DialogTitle>
          <DialogDescription className="sr-only">
            {resolvedDescription}
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-2">
          <p className="text-muted-foreground text-sm">{resolvedDescription}</p>
          <TagMultiSelect
            options={tagOptions}
            value={selectedTagIds}
            onValueChange={(ids) => {
              if (ids.length > MAX_TAGS_PER_ENTITY) return;
              setDraft({ key: currentTagKey, ids });
            }}
            placeholder={t`Select tags`}
            searchPlaceholder={
              onCreateTag ? t`Search or add tags...` : t`Search tags...`
            }
            disabled={loading}
            onCreateTag={onCreateTag}
            onCreatingChange={handleCreatingChange}
            noTagsFoundLabel={t`No tags found.`}
            noTagsYetLabel={t`No tags yet.`}
            noTagsYetHint={t`Type a name above or choose Create tag.`}
            createTagLabel={t`Create tag`}
            creatingLabel={t`Creating`}
            createTagWithNameLabel={(name) => t`Create "${name}"`}
          />
          <p className="text-muted-foreground text-xs" aria-live="polite">
            {atTagLimit
              ? t`Maximum of ${tagLimit} tags reached.`
              : t`${selectedCount} of ${tagLimit} tags selected`}
          </p>
        </DialogSection>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(null);
              onClose();
            }}
            disabled={loading || isCreatingTag}
            text={t`Cancel`}
          />
          <Button
            onClick={async () => {
              await onConfirm(selectedTagIds);
            }}
            disabled={loading || isCreatingTag}
            loading={loading}
            text={loading ? t`Saving` : t`Save`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
