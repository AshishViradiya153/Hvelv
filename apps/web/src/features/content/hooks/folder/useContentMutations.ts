"use client";

import { useCallback, useMemo, type RefObject } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  destroyContentItems,
  moveContentItems,
  permDeleteContentItems,
  restoreContentItems,
  trashContentItems,
  type ContentSelection,
} from "@/features/content/shared/folder/mutations.ts";
import {
  isDataroomScope,
  type ContentScope,
} from "@/features/content/shared/folder/scope.ts";
import type { RoomTreeRef } from "@/features/datarooms";
import { refreshFolders } from "@/lib/query/refreshFolders";

export interface RefreshAfterMutationOptions {
  includeDocuments?: boolean | undefined;
  folderIds?: string[] | undefined;
}

export function useContentMutations(
  scope: ContentScope,
  options?: {
    treeRef?: RefObject<RoomTreeRef | null> | undefined;
  },
) {
  const { i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);

  const refreshAfterMutation = useCallback(
    async (refreshOptions?: RefreshAfterMutationOptions) => {
      await refreshFolders({
        orgSlug: scope.organizationSlug,
        isDataroom: isDataroomScope(scope),
        roomId: isDataroomScope(scope) ? scope.dataroomId : undefined,
        treeRef: options?.treeRef,
        includeDocuments: refreshOptions?.includeDocuments ?? true,
        folderIds: refreshOptions?.folderIds,
      });
    },
    [options?.treeRef, scope],
  );

  const moveItems = useCallback(
    (params: ContentSelection & { targetFolderId: string | null }) =>
      moveContentItems(scope, params, translate),
    [scope, translate],
  );

  const trashItems = useCallback(
    (params: ContentSelection) => trashContentItems(scope, params, translate),
    [scope, translate],
  );

  const restoreItems = useCallback(
    (params: ContentSelection) => restoreContentItems(scope, params, translate),
    [scope, translate],
  );

  const permDeleteItems = useCallback(
    (params: ContentSelection) =>
      permDeleteContentItems(scope, params, translate),
    [scope, translate],
  );

  const destroyItems = useCallback(
    (params: ContentSelection) => destroyContentItems(scope, params, translate),
    [scope, translate],
  );

  return {
    moveItems,
    trashItems,
    restoreItems,
    permDeleteItems,
    destroyItems,
    refreshAfterMutation,
  };
}
