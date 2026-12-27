"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import { rebalanceRoomNodes } from "@/features/content/shared/nodes/service/helpers/restMutations.ts";
import type { ListOptions } from "@/features/content/shared/tables/params/tableParams.ts";
import {
  canManualReorder,
  contentNodeOrderKey,
  moveItemAtIndex,
  renumberContentIndexes,
  sameListItems,
  useOptionalRoomReadOnly,
} from "@/features/datarooms";
import { useFolderTree } from "@/features/folders";
import type { ContentFilter } from "@/lib/constants";
import { invalidateRoomTreeLive } from "@/lib/query/invalidation";
import {
  cancelContentListQueries,
  patchCurrentContentPage,
  restoreContentPageSnapshots,
  type ContentPageSnapshot,
} from "@/lib/query/patchContentNodesPage";
import { refreshFolders } from "@/lib/query/refreshFolders";

type ContentInlineReorderArgs = {
  items: ContentNodeRow[];
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string | undefined;
  isDataroom: boolean;
  activeFilter: ContentFilter;
  listParams: ListOptions;
  tagIds: string[];
};

export function useContentInlineReorder({
  items,
  organizationSlug,
  organizationId: _organizationId,
  dataRoomId,
  isDataroom,
  activeFilter,
  listParams,
  tagIds,
}: ContentInlineReorderArgs) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const readOnly = useOptionalRoomReadOnly();
  const treeContext = useFolderTree();

  const canReorder = useMemo(
    () =>
      Boolean(dataRoomId) &&
      items.length > 1 &&
      canManualReorder({
        isDataroom,
        activeFilter,
        listParams,
        tagIds,
        readOnly,
      }),
    [
      activeFilter,
      dataRoomId,
      isDataroom,
      items.length,
      listParams,
      readOnly,
      tagIds,
    ],
  );

  const [displayItems, setDisplayItems] = useState(items);
  const [isSaving, setIsSaving] = useState(false);

  // Resync when items change while idle AND when a save settles: a
  // refetch that landed during the save must replace the optimistic
  // display once isSaving flips back, or a failed reorder stays on screen.
  const [prevSync, setPrevSync] = useState({ items, isSaving });
  if (!sameListItems(prevSync.items, items) || prevSync.isSaving !== isSaving) {
    setPrevSync({ items, isSaving });
    if (!isSaving) {
      setDisplayItems(items);
    }
  }

  const handleSortableMove = useCallback(
    ({
      activeIndex,
      overIndex,
    }: {
      activeIndex: number;
      overIndex: number;
    }) => {
      if (!canReorder || !dataRoomId || isSaving) return;
      if (activeIndex === overIndex) return;

      const prev = displayItems;
      const active = prev[activeIndex];
      const over = prev[overIndex];
      if (!active || !over) return;
      if ((active.parentId ?? null) !== (over.parentId ?? null)) return;

      const next = renumberContentIndexes(
        moveItemAtIndex(prev, activeIndex, overIndex),
      );
      const prevOrderKey = contentNodeOrderKey(prev);
      setDisplayItems(next);
      setIsSaving(true);

      const parentFolderId = active.parentId ?? null;
      const affectsTree = active.kind === "folder" || active.kind === "section";

      void (async () => {
        let snapshots: ContentPageSnapshot[] = [];
        try {
          await cancelContentListQueries(
            organizationSlug,
            { roomId: dataRoomId },
            queryClient,
          );
          snapshots = patchCurrentContentPage(
            organizationSlug,
            dataRoomId,
            prevOrderKey,
            next,
            queryClient,
          );
          const result = await rebalanceRoomNodes({
            dataRoomId,
            parentFolderId,
            activeNodeId: active.nodeId,
            overNodeId: over.nodeId,
          });

          if (!result.success) {
            restoreContentPageSnapshots(snapshots, queryClient);
            setDisplayItems(prev);
            toast.error(result.error ?? t`Failed to save order`);
            await refreshFolders({
              orgSlug: organizationSlug,
              isDataroom: true,
              roomId: dataRoomId,
              includeDocuments: true,
              treeRef: treeContext?.treeRef,
              folderIds: parentFolderId ? [parentFolderId] : undefined,
            });
            return;
          }

          if (snapshots.length === 0) {
            // Cache patch missed (order changed under us): resync from
            // the server, which now holds the applied order.
            await refreshFolders({
              orgSlug: organizationSlug,
              isDataroom: true,
              roomId: dataRoomId,
              includeDocuments: true,
              treeRef: treeContext?.treeRef,
              folderIds: parentFolderId ? [parentFolderId] : undefined,
            });
          } else if (affectsTree) {
            await invalidateRoomTreeLive(organizationSlug, dataRoomId);
            if (parentFolderId) {
              treeContext?.treeRef.current?.refreshFolderChildren(
                parentFolderId,
              );
            }
          }
        } catch {
          restoreContentPageSnapshots(snapshots, queryClient);
          setDisplayItems(prev);
          toast.error(t`Failed to save order`);
          await refreshFolders({
            orgSlug: organizationSlug,
            isDataroom: true,
            roomId: dataRoomId,
            includeDocuments: true,
            treeRef: treeContext?.treeRef,
            folderIds: parentFolderId ? [parentFolderId] : undefined,
          });
        } finally {
          setIsSaving(false);
        }
      })();
    },
    [
      canReorder,
      dataRoomId,
      displayItems,
      isSaving,
      organizationSlug,
      queryClient,
      t,
      treeContext?.treeRef,
    ],
  );

  return {
    canReorder,
    displayItems: canReorder ? displayItems : items,
    handleSortableMove,
    isSaving,
    reorderLabel: t`Reorder`,
  };
}
