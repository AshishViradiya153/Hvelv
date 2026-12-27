import type { OrgActionContext } from "@/features/auth/server/flows/actionMiddleware";
import { tagBelongsToOrg } from "@/features/tags/server/tagBelongsToOrg";

/** Shared single/bulk create gates. Each returns the failure message, or
 * null when the target is allowed. Order differs per action by design:
 * personal checks run before the library section check in createFolder. */
export function folderCreateTargetError(_args: {
  context: OrgActionContext;
  dataRoomId: string | null | undefined;
}): string | null {
  return null;
}

export function folderSectionTargetError(args: {
  dataRoomId: string | null | undefined;
  intoSectionId?: string | null | undefined;
}): string | null {
  if (!args.dataRoomId && args.intoSectionId) {
    return "Sections are only available in datarooms";
  }
  return null;
}

type PersonalCreateGate =
  | { ok: true; organizationId: string; finalTagId: string | undefined }
  | { ok: false; error: string };

export async function gatePersonalFolderCreate(args: {
  context: OrgActionContext;
  activeFilter: string;
  dataRoomId: string | null | undefined;
  intoSectionId?: string | null | undefined;
  tagId?: string | undefined;
}): Promise<PersonalCreateGate> {
  if (args.activeFilter === "deleted") {
    return {
      ok: false,
      error:
        "Cannot create folders from the Trash view. Switch to the active view first.",
    };
  }
  if (args.dataRoomId || args.intoSectionId) {
    return {
      ok: false,
      error: "Personal folders cannot be placed in a dataroom",
    };
  }
  const organizationId = args.context.organization.id;
  const finalTagId = args.tagId?.trim() || undefined;
  if (finalTagId && !(await tagBelongsToOrg(organizationId, finalTagId))) {
    return { ok: false, error: "Tag is invalid for this organization" };
  }
  return { ok: true, organizationId, finalTagId };
}
