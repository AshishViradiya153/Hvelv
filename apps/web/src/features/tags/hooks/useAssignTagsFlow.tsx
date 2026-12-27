"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useOrg } from "@/features/organization";

import { AssignTagsDialog } from "../components/AssignTagsDialog";
import {
  useContentTagAssignment,
  type AssignableType,
} from "./useContentTagAssignment";
import { useCreateTagOption } from "./useCreateTagOption";
import type { TagOption } from "./useTagOptions";

export type AssignTagsTarget = {
  contentType: AssignableType;
  id: string;
  dataRoomId?: string | undefined;
  nodeId?: string | undefined;
};

export type AssignTagsSession = {
  targets: AssignTagsTarget[];
  initialTagIds: string[];
  description: string;
  title?: string | undefined;
  resetSelectionOnSave: boolean;
};

export function useAssignTagsFlow(organizationSlug: string) {
  const { t } = useLingui();
  const { organizationId = "" } = useOrg();
  const { tagOptions, handleCreateTag, LimitDialog } = useCreateTagOption(
    organizationSlug,
    organizationId,
  );
  const {
    isPending: isAssignTagsPending,
    loadTagIds,
    saveTagIdsMany,
  } = useContentTagAssignment(organizationId, organizationSlug);
  const [session, setSession] = useState<AssignTagsSession | null>(null);
  const openGenerationRef = useRef(0);

  const close = useCallback(() => {
    openGenerationRef.current += 1;
    setSession(null);
  }, []);

  const openSingle = useCallback(
    async (params: {
      contentType: AssignableType;
      id: string;
      itemLabel: string;
      dataRoomId?: string | undefined;
      nodeId?: string | undefined;
      description?: string | undefined;
      title?: string | undefined;
    }) => {
      const generation = ++openGenerationRef.current;
      let initialTagIds: string[];
      try {
        // Always resolve from the server on open: row-cached fallbacks and the
        // catalog can both be stale (a tag created elsewhere is assigned but
        // not listed), and the replace-all save would drop the missing id.
        initialTagIds = await loadTagIds(
          params.contentType,
          params.id,
          params.dataRoomId,
          params.nodeId,
        );
      } catch {
        if (generation !== openGenerationRef.current) return;
        toast.error(t`Could not load tags. Please try again.`);
        return;
      }
      // A newer open (or close) superseded this load: never overwrite it.
      if (generation !== openGenerationRef.current) return;
      const itemLabel = params.itemLabel;
      setSession({
        targets: [
          {
            contentType: params.contentType,
            id: params.id,
            dataRoomId: params.dataRoomId,
            nodeId: params.nodeId,
          },
        ],
        initialTagIds,
        description: params.description ?? t`Assign tags to "${itemLabel}".`,
        title: params.title,
        resetSelectionOnSave: false,
      });
    },
    [loadTagIds, t],
  );

  const openBulk = useCallback(
    (params: {
      targets: AssignTagsTarget[];
      countLabel: "link" | "item" | "contact";
      title?: string | undefined;
      description?: string | undefined;
    }) => {
      openGenerationRef.current += 1;
      const n = params.targets.length;
      const countLabel = params.countLabel;
      setSession({
        targets: params.targets,
        initialTagIds: [],
        description:
          params.description ??
          (countLabel === "link"
            ? t`Assign tags to ${plural(n, { one: "# link.", other: "# links. This replaces their existing tags." })}`
            : countLabel === "item"
              ? t`Assign tags to ${plural(n, { one: "# item.", other: "# items. This replaces their existing tags." })}`
              : t`Assign tags to ${plural(n, { one: "# contact.", other: "# contacts. This replaces their existing tags." })}`),
        title: params.title,
        resetSelectionOnSave: true,
      });
    },
    [t],
  );

  return {
    tagOptions,
    handleCreateTag,
    LimitDialog,
    isAssignTagsPending,
    session,
    close,
    openSingle,
    openBulk,
    saveTagIdsMany,
  };
}

type AssignTagsDialogHostProps = {
  session: AssignTagsSession | null;
  tagOptions: TagOption[];
  handleCreateTag?: ((name: string) => Promise<TagOption | null>) | undefined;
  isAssignTagsPending: boolean;
  onClose: () => void;
  saveTagIdsMany: ReturnType<typeof useContentTagAssignment>["saveTagIdsMany"];
  onAfterSave: () => void | Promise<void>;
  onClearSelection?: (() => void) | undefined;
  LimitDialog: ReactNode;
};

export function AssignTagsDialogHost({
  session,
  tagOptions,
  handleCreateTag,
  isAssignTagsPending,
  onClose,
  saveTagIdsMany,
  onAfterSave,
  onClearSelection,
  LimitDialog,
}: AssignTagsDialogHostProps) {
  const { t } = useLingui();
  // A save can outlive the dialog it started in: compare the session the save
  // belongs to against the current one before closing or clearing selection.
  const currentSessionRef = useRef(session);
  useEffect(() => {
    currentSessionRef.current = session;
  }, [session]);

  return (
    <>
      <AssignTagsDialog
        isOpen={session !== null}
        onClose={onClose}
        tagOptions={tagOptions}
        currentTagIds={session?.initialTagIds ?? []}
        loading={isAssignTagsPending}
        title={session?.title ?? t`Assign tags`}
        description={session?.description ?? t`Assign tags.`}
        onCreateTag={handleCreateTag}
        onConfirm={async (tagIds) => {
          if (!session) return;
          const activeSession = session;
          const result = await saveTagIdsMany(activeSession.targets, tagIds);
          // Partial save: refresh what landed, but keep the dialog (and the
          // row selection) open so the user can retry the failed targets.
          if (result.succeeded === 0) return;
          await onAfterSave();
          // The dialog was closed (or reopened for something else) while the
          // save was in flight: never close the newer dialog or clear its
          // selection from this late completion.
          if (currentSessionRef.current !== activeSession) return;
          if (!result.success) return;
          const shouldClearSelection = activeSession.resetSelectionOnSave;
          onClose();
          if (shouldClearSelection) {
            onClearSelection?.();
          }
        }}
      />
      {LimitDialog}
    </>
  );
}
