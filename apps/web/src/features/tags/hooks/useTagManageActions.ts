"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  deleteTagOptimistic,
  isPendingTagId,
  updateTagOptimistic,
} from "@/features/tags/client";
import type { Tag } from "@/features/tags/hooks/useTags";

import type { TagRowAction } from "../components/options/tagActions";

interface TagManageActionsOptions {
  organizationSlug: string;
  organizationId: string;
  onTagDeleted?: ((tag: Tag) => void) | undefined;
}

export function useTagManageActions({
  organizationSlug,
  organizationId,
  onTagDeleted,
}: TagManageActionsOptions) {
  const { t } = useLingui();
  const [isPending, setIsPending] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [isEditOpen, setEditOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<string | undefined>(undefined);

  const openEdit = useCallback(
    (tag: Tag) => {
      if (isPendingTagId(tag.id)) {
        toast.message(t`Tag is still syncing…`);
        return;
      }
      setSelectedTag(tag);
      setEditName(tag.name);
      setEditColor(tag.color || undefined);
      setEditOpen(true);
    },
    [t],
  );

  const openDelete = useCallback((tag: Tag) => {
    setSelectedTag(tag);
    setDeleteOpen(true);
  }, []);

  const handleRowAction = useCallback(
    (action: string, tag: Tag) => {
      if (action === "edit") {
        openEdit(tag);
        return;
      }
      if (action === "delete") {
        openDelete(tag);
      }
    },
    [openDelete, openEdit],
  );

  const onDeleteDialogChange = useCallback(
    (open: boolean) => {
      if (isPending) return;
      setDeleteOpen(open);
      if (!open) setSelectedTag(null);
    },
    [isPending],
  );

  const handleEditDialogOpenChange = useCallback(
    (open: boolean) => {
      if (isPending) return;
      setEditOpen(open);
      if (!open) setSelectedTag(null);
    },
    [isPending],
  );

  const cancelDelete = useCallback(() => {
    onDeleteDialogChange(false);
  }, [onDeleteDialogChange]);

  const cancelEdit = useCallback(() => {
    handleEditDialogOpenChange(false);
  }, [handleEditDialogOpenChange]);

  const confirmDelete = useCallback(() => {
    if (!selectedTag || isPending) return;
    const tag = selectedTag;

    void (async () => {
      setIsPending(true);
      try {
        const { sync } = await deleteTagOptimistic(
          organizationSlug,
          organizationId,
          tag,
        );
        setDeleteOpen(false);
        setSelectedTag(null);

        const result = await sync;
        if (!result.ok) {
          toast.error(result.message ? t(result.message) : result.error);
        } else {
          onTagDeleted?.(tag);
          toast.success(t`Tag deleted`);
        }
      } finally {
        setIsPending(false);
      }
    })();
  }, [
    isPending,
    onTagDeleted,
    organizationId,
    organizationSlug,
    selectedTag,
    t,
  ]);

  const confirmEdit = useCallback(() => {
    if (!selectedTag || isPending) return;
    if (!editName.trim()) {
      toast.error(t`Tag name is required`);
      return;
    }

    const previous = selectedTag;
    const input = {
      name: editName.trim(),
      color: editColor ?? null,
    };

    void (async () => {
      setIsPending(true);
      try {
        const { sync } = await updateTagOptimistic(
          organizationSlug,
          organizationId,
          previous.id,
          input,
          previous,
        );
        setEditOpen(false);
        setSelectedTag(null);

        const result = await sync;
        if (!result.ok) {
          toast.error(result.message ? t(result.message) : result.error);
        } else {
          toast.success(t`Tag updated`);
        }
      } finally {
        setIsPending(false);
      }
    })();
  }, [
    editColor,
    editName,
    isPending,
    organizationId,
    organizationSlug,
    selectedTag,
    t,
  ]);

  return {
    selectedTag,
    isPending,
    isDeleteOpen,
    isEditOpen,
    editName,
    editColor,
    onDeleteDialogChange,
    handleEditDialogOpenChange,
    setEditName,
    setEditColor,
    openEdit,
    openDelete,
    handleRowAction: handleRowAction as (
      action: TagRowAction,
      tag: Tag,
    ) => void,
    cancelDelete,
    cancelEdit,
    confirmDelete,
    confirmEdit,
  };
}

export type TagManageActions = ReturnType<typeof useTagManageActions>;
