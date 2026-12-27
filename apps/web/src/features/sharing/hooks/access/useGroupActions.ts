"use client";

import { useCallback } from "react";

import {
  archiveGroup,
  createGroup,
  deleteGroup,
  unarchiveGroup,
  updateGroup,
} from "@/lib/actions/group";
import { addGroupMembersByEmail } from "@/lib/actions/groupMembers";
import { updateGroupPermissions } from "@/lib/actions/groupPerms";
import { invalidateOrgGroups } from "@/lib/query/invalidation";

type GroupActionsScope = {
  organizationSlug: string;
  organizationId: string;
};

export type GroupCreate = {
  name: string;
  description?: string | undefined;
  allowForEveryone?: boolean | undefined;
  enableAllowList?: boolean | undefined;
  allowList?: string[] | undefined;
  dataRoomId?: string | undefined;
};

export type GroupUpdate = {
  groupId: string;
  name?: string | undefined;
  description?: string | undefined;
  allowForEveryone?: boolean | undefined;
};

export type GroupMembers = {
  groupId: string;
  emails: string;
};

export type GroupPermissions = {
  groupId: string;
  permissions: Array<{
    documentId?: string | undefined;
    folderId?: string | undefined;
    canView: boolean;
    canDownload: boolean;
  }>;
};

/** Every group write refreshes list/page/tree; only list has derived counts. */
export function useGroupActions({
  organizationSlug,
  organizationId,
}: GroupActionsScope) {
  const refresh = useCallback(async () => {
    await invalidateOrgGroups(organizationSlug);
  }, [organizationSlug]);

  const create = useCallback(
    async (input: GroupCreate) => {
      const result = await createGroup({ ...input, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const update = useCallback(
    async (input: GroupUpdate) => {
      const result = await updateGroup({ ...input, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const archive = useCallback(
    async (groupId: string) => {
      const result = await archiveGroup({ groupId, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const unarchive = useCallback(
    async (groupId: string) => {
      const result = await unarchiveGroup({ groupId, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const remove = useCallback(
    async (groupId: string) => {
      const result = await deleteGroup({ groupId, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const addMembers = useCallback(
    async (input: GroupMembers) => {
      const result = await addGroupMembersByEmail({ ...input, organizationId });
      if (result.success) await refresh();
      return result;
    },
    [organizationId, refresh],
  );

  const savePermissions = useCallback(
    async (input: GroupPermissions) => {
      const result = await updateGroupPermissions({ ...input, organizationId });
      if (result.success) {
        try {
          await refresh();
        } catch (error) {
          console.error("Group permissions saved but refresh failed:", error);
        }
      }
      return result;
    },
    [organizationId, refresh],
  );

  return {
    create,
    update,
    archive,
    unarchive,
    remove,
    addMembers,
    savePermissions,
  };
}
