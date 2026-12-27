"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { InlineEditableText } from "@/components/common/InlineEditableText";
import type { ContentNodeSectionRow } from "@/features/content/server/queries/shared/contentNodes";
import {
  patchLibraryNode,
  patchRoomNode,
} from "@/features/content/shared/nodes/service/helpers/restMutations.ts";
import {
  invalidateOrgContent,
  invalidateRoomTreeLive,
} from "@/lib/query/invalidation";
import {
  cancelContentListQueries,
  patchContentNodeInPages,
  restoreContentPageSnapshots,
} from "@/lib/query/patchContentNodesPage";

interface SectionNameCellProps {
  section: ContentNodeSectionRow;
  organizationSlug: string;
  dataRoomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  editing: boolean;
  setEditingId: (sectionId: string | null) => void;
  readOnly?: boolean | undefined;
}

export function SectionNameCell({
  section,
  organizationSlug,
  dataRoomId,
  space,
  editing,
  setEditingId,
  readOnly = false,
}: SectionNameCellProps) {
  const { t } = useLingui();

  const onCommit = useCallback(
    async (nextValue: string) => {
      const name = nextValue.trim();
      if (!name || name === section.name) return;

      // Cancel in-flight list fetches first: a late refetch landing after
      // the patch would overwrite the optimistic name.
      await cancelContentListQueries(organizationSlug, {
        roomId: dataRoomId,
        space,
      });

      const snapshots = patchContentNodeInPages(organizationSlug, {
        roomId: dataRoomId,
        space,
        nodeId: section.nodeId,
        patch: { name },
      });

      let result;
      try {
        result = dataRoomId
          ? await patchRoomNode({ dataRoomId, nodeId: section.nodeId, name })
          : await patchLibraryNode({ nodeId: section.nodeId, name });
      } catch (error) {
        // Transport throw: same rollback as a {success:false} result, or
        // the cache would keep showing a name the server never accepted.
        restoreContentPageSnapshots(snapshots);
        toast.error(
          error instanceof Error ? error.message : t`Failed to rename section`,
        );
        return false;
      }

      if (!result.success) {
        restoreContentPageSnapshots(snapshots);
        toast.error(result.error || t`Failed to rename section`);
        return false;
      }

      try {
        if (dataRoomId) {
          await invalidateRoomTreeLive(organizationSlug, dataRoomId);
        } else {
          await invalidateOrgContent(organizationSlug);
        }
      } catch (error) {
        console.error("Renamed but refresh failed:", error);
      }
      return undefined;
    },
    [dataRoomId, organizationSlug, section.name, section.nodeId, space, t],
  );

  const onEditingChange = useCallback(
    (next: boolean) => {
      setEditingId(next ? section.nodeId : null);
    },
    [setEditingId, section.nodeId],
  );

  return (
    <div
      role="presentation"
      className="min-w-0 flex-1"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <InlineEditableText
        value={section.name}
        editing={editing}
        onEditingChange={onEditingChange}
        disabled={readOnly}
        ariaLabel={t`Rename section`}
        placeholder={t`Section name`}
        className="min-w-0 flex-1"
        buttonClassName="px-1 py-0.5 text-base font-semibold tracking-tight sm:text-lg"
        inputClassName="h-9 w-full max-w-xl text-base font-semibold sm:text-lg"
        editIconVisibility="hover"
        onCommit={onCommit}
      />
    </div>
  );
}
