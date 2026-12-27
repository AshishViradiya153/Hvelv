import "server-only";

import { contentScopeForRole } from "@/features/auth";
import type { OrgActionContext } from "@/features/auth/server";
import { dataroomWritableError } from "@/features/datarooms/server";
import { tagBelongsToOrg } from "@/features/tags/server";
import type { ContentFilter, FolderDbStatus } from "@/lib/constants";

import { resolveFolderParent } from "./resolveParent";

export type ResolvedCreateFolderContext = {
  organization: { id: string };
  dataroom: { id: string; name: string } | null;
  parentId: string | null;
  parentName: string | null;
  finalTagId: string | undefined;
  folderRowListDbStatus: FolderDbStatus;
};

export async function resolveCreateFolderContext(
  context: OrgActionContext,
  params: {
    parentFolderId: string | null | undefined;
    activeFilter: ContentFilter;
    dataRoomId: string | null;
    tagId: string | undefined;
    space?: "library" | "personal" | undefined;
    ownerId?: string | null | undefined;
  },
): Promise<
  { ok: true; ctx: ResolvedCreateFolderContext } | { ok: false; error: string }
> {
  if (params.activeFilter === "deleted") {
    return {
      ok: false,
      error:
        "Cannot create folders from the Trash view. Switch to the active view first.",
    };
  }

  const organization = context.organizationMember.organization;

  // A member excluded from the room must not build folders in it; archived
  // rooms are read-only.
  if (params.dataRoomId) {
    const roomError = await dataroomWritableError(
      params.dataRoomId,
      organization.id,
      {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      },
    );
    if (roomError) return { ok: false, error: roomError };
  }

  const finalTagId = params.tagId?.trim() || undefined;
  if (finalTagId && !(await tagBelongsToOrg(organization.id, finalTagId))) {
    return { ok: false, error: "Tag is invalid for this organization" };
  }

  const parentResolved = await resolveFolderParent({
    organizationId: organization.id,
    parentFolderId: params.parentFolderId,
    dataRoomId: params.dataRoomId,
    activeFilter: params.activeFilter,
    space: params.space,
    ownerId: params.ownerId,
  });

  if (!parentResolved.ok) {
    return { ok: false, error: parentResolved.error };
  }

  const { dataroom, parentId, parentName, folderRowListDbStatus } =
    parentResolved.ctx;

  return {
    ok: true,
    ctx: {
      organization,
      dataroom,
      parentId,
      parentName,
      finalTagId,
      folderRowListDbStatus,
    },
  };
}
