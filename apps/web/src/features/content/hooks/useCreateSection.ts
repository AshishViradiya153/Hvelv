"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { createRoomSectionNode } from "@/features/content/shared/nodes/service/helpers/restMutations.ts";
import { requestSectionRename } from "@/features/content/shared/tables/params/sectionIntent.ts";
import { useFolderTree } from "@/features/folders";
import {
  invalidateOrgContent,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";
import { refreshFolders } from "@/lib/query/refreshFolders";

export type CreateSectionPlacement = {
  parentId?: string | null | undefined;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  name?: string | undefined;
};

export function useCreateSection(params: {
  organizationSlug: string;
  dataRoomId?: string | null | undefined;
}) {
  const { organizationSlug, dataRoomId } = params;
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const treeContext = useFolderTree();
  const [isCreating, setIsCreating] = useState(false);
  const isCreatingRef = useRef(false);

  const createSection = useCallback(
    async (placement: CreateSectionPlacement = {}) => {
      if (!dataRoomId) {
        toast.error(t`Sections are only available in datarooms`);
        return null;
      }
      if (isCreatingRef.current) return null;
      isCreatingRef.current = true;
      setIsCreating(true);
      try {
        const result = await createRoomSectionNode(
          {
            dataRoomId,
            name: placement.name,
            parentId: placement.parentId ?? null,
            beforeNodeId: placement.beforeNodeId,
            afterNodeId: placement.afterNodeId,
          },
          tr,
        );

        if (!result.success || !result.data) {
          toast.error(result.error || t`Failed to create section`);
          return null;
        }

        const parentId = result.data.parentId;
        await Promise.all([
          dataRoomId
            ? invalidateRoomCaches(organizationSlug, dataRoomId)
            : invalidateOrgContent(organizationSlug),
          refreshFolders({
            orgSlug: organizationSlug,
            isDataroom: Boolean(dataRoomId),
            roomId: dataRoomId,
            treeRef: treeContext?.treeRef,
            folderIds: parentId != null ? [parentId] : undefined,
          }),
        ]);

        requestSectionRename(result.data.id);
        return result.data;
      } finally {
        isCreatingRef.current = false;
        setIsCreating(false);
      }
    },
    [dataRoomId, organizationSlug, t, tr, treeContext?.treeRef],
  );

  return { createSection, isCreating };
}
