"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  clearMoveSelection,
  type MoveDragPayload,
} from "@hvelv/ui/components/dataTable/contentMoveDnd";

import {
  canDropContentMoveOnFolder,
  moveNodesAcrossSpaces,
  notifyContentMoveSuccess,
  resolveContentScope,
  useContentMutations,
} from "@/features/content";

import { useFolderTree } from "../tree/Context";

export type MoveSpace = "library" | "personal";

interface MoveAcrossSpacesOptions {
  organizationId: string;
  organizationSlug: string;
  space?: MoveSpace | undefined;
}

/** Node id per item; missing ids are invalid (no library-only legacy fallback). */
function resolveCrossSpaceNodeIds(
  payload: MoveDragPayload,
): Array<string | undefined> {
  return payload.items.map((item) =>
    item.itemType === "folder" ? (item.nodeId ?? item.id) : item.nodeId,
  );
}

/** Direct move to the destination space's root on nav-item drop; the server enforces plan/ownership. */
export function useMoveAcrossSpaces({
  organizationId,
  organizationSlug,
  space = "library",
}: MoveAcrossSpacesOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const treeContext = useFolderTree();

  const scope = useMemo(
    () =>
      resolveContentScope({
        organizationId,
        organizationSlug,
        isDataroom: false,
        space,
      }),
    [organizationId, organizationSlug, space],
  );

  const { refreshAfterMutation } = useContentMutations(scope, {
    treeRef: treeContext?.treeRef,
  });

  const canDrop = useCallback(
    (payload: MoveDragPayload, toSpace: MoveSpace) => {
      if (toSpace === space) return false;
      if (resolveCrossSpaceNodeIds(payload).some((id) => !id)) return false;
      return canDropContentMoveOnFolder(payload, { id: null }, tr).valid;
    },
    [space, tr],
  );

  const handleDrop = useCallback(
    async (payload: MoveDragPayload, toSpace: MoveSpace) => {
      if (!canDrop(payload, toSpace)) {
        toast.error(t`Cannot move items here`);
        return;
      }

      const nodeIds = resolveCrossSpaceNodeIds(payload).filter(
        (id): id is string => Boolean(id),
      );

      toast.promise(
        moveNodesAcrossSpaces(nodeIds, space, msgTr(i18n)).then(
          async (result) => {
            await refreshAfterMutation();
            if ((result.completedNodeIds?.length ?? 0) > 0) {
              clearMoveSelection();
              notifyContentMoveSuccess();
            }
            if (!result.success) {
              throw new Error(result.error ?? t`Failed to move items`);
            }
            return result;
          },
        ),
        {
          loading: t`Moving items...`,
          success: t`Items moved successfully`,
          error: (error: unknown) =>
            error instanceof Error ? error.message : t`Failed to move items`,
        },
      );
    },
    [canDrop, i18n, refreshAfterMutation, space, t],
  );

  return { canDrop, handleDrop };
}
