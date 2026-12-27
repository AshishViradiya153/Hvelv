"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  clearMoveSelection,
  type MoveDragPayload,
  type MoveFolderTarget,
} from "@hvelv/ui/components/dataTable/contentMoveDnd";

import {
  canDropContentMoveOnFolder,
  notifyContentMoveSuccess,
  resolveContentMoveIds,
  resolveContentScope,
  useContentMutations,
} from "@/features/content";

import { useFolderTree } from "../tree/Context";

interface ContentMoveToFolderOptions {
  organizationId: string;
  organizationSlug: string;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
}

export function useMoveToFolder({
  organizationId,
  organizationSlug,
  isDataroom,
  dataroomId,
  space = "library",
}: ContentMoveToFolderOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const treeContext = useFolderTree();

  const scope = useMemo(
    () =>
      resolveContentScope({
        organizationId,
        organizationSlug,
        isDataroom,
        dataroomId,
        space,
      }),
    [dataroomId, isDataroom, organizationId, organizationSlug, space],
  );

  const { moveItems, refreshAfterMutation } = useContentMutations(scope, {
    treeRef: treeContext?.treeRef,
  });

  const handleDrop = useCallback(
    async (payload: MoveDragPayload, target: MoveFolderTarget) => {
      const validation = canDropContentMoveOnFolder(payload, target, tr);
      if (!validation.valid) {
        toast.error(validation.reason ?? t`Cannot move items here`);
        return;
      }

      const { folderIds, documentIds, nodeIds } = resolveContentMoveIds(
        payload,
        target.id,
      );

      toast.promise(
        moveItems({
          documentIds,
          folderIds,
          ...(nodeIds.length === folderIds.length + documentIds.length
            ? { nodeIds }
            : {}),
          targetFolderId: target.id,
        }),
        {
          loading: t`Moving items...`,
          success: (result) => {
            if (result.success) {
              void refreshAfterMutation({
                folderIds: target.id ? [target.id] : undefined,
              });
              clearMoveSelection();
              notifyContentMoveSuccess();
              return t`Items moved successfully`;
            }
            if ((result.completedNodeIds?.length ?? 0) > 0) {
              void refreshAfterMutation({
                folderIds: result.completedNodeIds,
              });
            }
            throw new Error(result.error ?? t`Failed to move items`);
          },
          error: (error) =>
            error instanceof Error ? error.message : t`Failed to move items`,
        },
      );
    },
    [moveItems, refreshAfterMutation, t, tr],
  );

  return { handleDrop };
}
