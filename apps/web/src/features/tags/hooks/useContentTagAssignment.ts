"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { getContentTags, updateContentTags } from "@/lib/actions/tag";
import type { AssignableType } from "@/lib/constants/content";

import { tagsCatalogStore } from "../client/tagsCatalog";

export type { AssignableType } from "@/lib/constants/content";

export type ContentTagTarget = {
  contentType: AssignableType;
  id: string;
  dataRoomId?: string | undefined;
  /** Exact placement for document targets (disambiguates library vs personal). */
  nodeId?: string | undefined;
};

export type SaveTagAssignmentResult = {
  /** True only when every target saved. */
  success: boolean;
  succeeded: number;
  failed: number;
};

export function useContentTagAssignment(
  organizationId: string,
  organizationSlug?: string,
) {
  const { t } = useLingui();
  const [isPending, setIsPending] = useState(false);

  const loadTagIds = useCallback(
    async (
      contentType: AssignableType,
      id: string,
      dataRoomId?: string,
      nodeId?: string,
    ): Promise<string[]> => {
      // Always refetch on open: a cached assignment from another session
      // would be silently reverted by the replace-all save below.
      const result = await getContentTags({
        contentType,
        id,
        organizationId,
        dataRoomId,
        nodeId,
      });
      if (!result.success) {
        // Never seed the assign dialog from a failed load: saving that
        // empty selection would wipe existing tags.
        throw new Error(result.error);
      }

      return result.data.tagIds;
    },
    [organizationId],
  );

  const saveTagIdsMany = useCallback(
    async (
      items: ContentTagTarget[],
      tagIds: string[],
    ): Promise<SaveTagAssignmentResult> => {
      if (items.length === 0) {
        return { success: true, succeeded: 0, failed: 0 };
      }
      setIsPending(true);
      const hasLinkTargets = items.some((item) => item.contentType === "link");

      // Bounded concurrency: allSettled per chunk so one rejected action
      // neither aborts remaining chunks nor loses the counts.
      const CONCURRENCY = 8;
      const runAll = async (): Promise<{
        succeeded: number;
        failed: number;
      }> => {
        let succeeded = 0;
        let failed = 0;
        for (let i = 0; i < items.length; i += CONCURRENCY) {
          const chunk = items.slice(i, i + CONCURRENCY);
          const settled = await Promise.allSettled(
            chunk.map(({ contentType, id, dataRoomId, nodeId }) =>
              updateContentTags({
                contentType,
                id,
                dataRoomId,
                nodeId,
                tagIds,
                organizationId,
              }),
            ),
          );
          settled.forEach((outcome) => {
            if (outcome.status === "fulfilled" && outcome.value.success) {
              succeeded++;
            } else {
              failed++;
            }
          });
        }
        return { succeeded, failed };
      };

      const savePromise = runAll();
      const totalItems = items.length;
      // Reject the toast promise on any failure: a resolved promise renders
      // the green success toast even when everything failed.
      const toastPromise = savePromise.then(({ succeeded, failed }) => {
        if (failed > 0) {
          throw new Error(
            t`Tags updated on ${succeeded} of ${totalItems} items`,
          );
        }
        return { succeeded, failed };
      });
      toast.promise(toastPromise, {
        loading: t`Assigning tags`,
        success: t`Tags updated`,
        error: (error) =>
          error instanceof Error ? error.message : t`Failed to assign tags`,
      });

      try {
        const { succeeded, failed } = await savePromise;
        // LinkTag writes change every tag's Links count; the catalog only
        // knows them after a reconcile.
        if (organizationSlug && hasLinkTargets && succeeded > 0) {
          tagsCatalogStore.scheduleReconcile(
            organizationSlug,
            undefined,
            organizationId,
          );
        }
        return { success: failed === 0, succeeded, failed };
      } catch {
        return { success: false, succeeded: 0, failed: items.length };
      } finally {
        setIsPending(false);
      }
    },
    [organizationId, organizationSlug, t],
  );

  return {
    isPending,
    loadTagIds,
    saveTagIdsMany,
  };
}
