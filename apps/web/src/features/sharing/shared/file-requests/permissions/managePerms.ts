import type { ViewerManagePerm } from "@hvelv/db/enums";

export const MANAGE_PERMS = ["replace", "version", "delete"] as const;

export type ManagePerm = ViewerManagePerm;
export type UpdateMode = "replace" | "version";

const PERM_SET = new Set<string>(MANAGE_PERMS);

export function hasDualUpdateModes(
  raw: readonly string[] | null | undefined,
): boolean {
  if (!raw?.length) return false;
  let sawReplace = false;
  let sawVersion = false;
  for (const entry of raw) {
    const perm = typeof entry === "string" ? entry.trim().toLowerCase() : "";
    if (perm === "replace") sawReplace = true;
    if (perm === "version") sawVersion = true;
    if (sawReplace && sawVersion) return true;
  }
  return false;
}

// Read-path sanitizer: replace|version are mutually exclusive. Write paths reject dual modes
// (hasDualUpdateModes in linkCrud/link actions, row validation in bulk CSV); normalization keeps first-wins.
export function normalizeManagePerms(
  raw: readonly string[] | null | undefined,
): ManagePerm[] {
  if (!raw?.length) return [];

  let updateMode: UpdateMode | null = null;
  let canDelete = false;

  for (const entry of raw) {
    const perm = typeof entry === "string" ? entry.trim().toLowerCase() : "";
    if (!PERM_SET.has(perm)) continue;
    const p = perm as ManagePerm;

    if (p === "replace" || p === "version") {
      if (!updateMode) updateMode = p;
      continue;
    }
    canDelete = true;
  }

  return [
    ...(updateMode ? ([updateMode] as const) : []),
    ...(canDelete ? (["delete"] as const) : []),
  ];
}

export function hasManagePerm(
  permissions: readonly string[] | null | undefined,
  perm: ManagePerm,
): boolean {
  return normalizeManagePerms(permissions).includes(perm);
}

export function isViewerUploadLink(link: {
  linkType?: string | null | undefined;
  viewerUploadEnabled?: boolean | null | undefined;
}): boolean {
  if (link.linkType === "FILE_REQUEST_LINK") return true;
  if (link.linkType === "DATAROOM_LINK") {
    return Boolean(link.viewerUploadEnabled);
  }
  return false;
}

export function isUploadCapable(input: {
  isCollect?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
  linkType?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  viewerUpload?: boolean | null | undefined;
  viewerUploadEnabled?: boolean | null | undefined;
}): boolean {
  if (input.isCollect === true || input.fileRequestMode === true) return true;
  if (input.linkType === "FILE_REQUEST_LINK") return true;
  return isDataroomViewerUpload(input);
}

export function normalizeUploadManagePerms(
  rawPermissions: readonly string[] | null | undefined,
  options: { isUploadCapable: boolean; canManageUploads: boolean },
): ManagePerm[] {
  if (!options.isUploadCapable || !options.canManageUploads) return [];
  return normalizeManagePerms(rawPermissions);
}

export function normalizeUploadFolderFlag(
  rawFlag: boolean | null | undefined,
  isUploadCapable: boolean,
): boolean {
  return isUploadCapable ? Boolean(rawFlag) : false;
}

/** Dataroom open-bucket upload (forces email auth like collect). */
export function isDataroomViewerUpload(input: {
  fileRequestMode?: boolean | undefined;
  isCollect?: boolean | undefined;
  linkType?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  viewerUpload?: boolean | null | undefined;
  viewerUploadEnabled?: boolean | null | undefined;
}): boolean {
  if (input.fileRequestMode === true || input.isCollect === true) return false;
  const uploadOn = Boolean(
    input.viewerUpload ?? input.viewerUploadEnabled ?? false,
  );
  if (!uploadOn) return false;
  if (input.linkType != null) return input.linkType === "DATAROOM_LINK";
  return Boolean(input.dataRoomId);
}

export function requiresVerifiedEmail(input: {
  fileRequestMode?: boolean | undefined;
  isCollect?: boolean | undefined;
  isFileRequest?: boolean | undefined;
  linkType?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  viewerUpload?: boolean | null | undefined;
  viewerUploadEnabled?: boolean | null | undefined;
  boardSectionIds?: readonly string[] | null | undefined;
  hasBoardSections?: boolean | undefined;
}): boolean {
  if (
    input.fileRequestMode === true ||
    input.isCollect === true ||
    input.isFileRequest === true ||
    input.linkType === "FILE_REQUEST_LINK"
  ) {
    return true;
  }
  if (
    input.hasBoardSections === true ||
    (input.boardSectionIds && input.boardSectionIds.length > 0)
  ) {
    return true;
  }
  return isDataroomViewerUpload(input);
}

function resolveUploaderEmailFlags(
  requireVerified: boolean,
  flags: {
    emailProtected?: boolean | null | undefined;
    emailAuthenticated?: boolean | null | undefined;
  },
  defaults?: { emailProtected?: boolean | undefined },
): { emailProtected: boolean; emailAuthenticated: boolean } {
  if (requireVerified) {
    return { emailProtected: true, emailAuthenticated: true };
  }
  return {
    emailProtected: Boolean(
      flags.emailProtected ?? defaults?.emailProtected ?? false,
    ),
    emailAuthenticated: Boolean(flags.emailAuthenticated),
  };
}

export function resolveManageEmail(
  rawPermissions: readonly string[] | null | undefined,
  flags: {
    emailProtected?: boolean | null | undefined;
    emailAuthenticated?: boolean | null | undefined;
  },
  options?: {
    requireVerifiedEmail?: boolean | undefined;
    defaultEmailProtected?: boolean | undefined;
  },
): {
  viewerManagePermissions: ManagePerm[];
  emailProtected: boolean;
  emailAuthenticated: boolean;
} {
  const viewerManagePermissions = normalizeManagePerms(rawPermissions);
  return {
    viewerManagePermissions,
    ...resolveUploaderEmailFlags(
      Boolean(options?.requireVerifiedEmail),
      flags,
      { emailProtected: options?.defaultEmailProtected },
    ),
  };
}

export function manageUpdateMode(
  permissions: readonly string[] | null | undefined,
): UpdateMode | null {
  for (const p of normalizeManagePerms(permissions)) {
    if (p === "replace" || p === "version") return p;
  }
  return null;
}

type ManageCapabilities = {
  updateMode: UpdateMode | null;
  canReplace: boolean;
  canVersion: boolean;
  canDelete: boolean;
};

export function manageCapabilities(
  raw: readonly string[] | null | undefined,
): ManageCapabilities {
  const permissions = normalizeManagePerms(raw);
  const updateMode =
    permissions.find(
      (permission): permission is UpdateMode =>
        permission === "replace" || permission === "version",
    ) ?? null;
  return {
    updateMode,
    canReplace: updateMode === "replace",
    canVersion: updateMode === "version",
    canDelete: permissions.includes("delete"),
  };
}

export function permissionsFromFlags(flags: {
  replace?: boolean | undefined;
  version?: boolean | undefined;
  delete?: boolean | undefined;
}): ManagePerm[] {
  return normalizeManagePerms([
    ...(flags.replace
      ? (["replace"] as const)
      : flags.version
        ? (["version"] as const)
        : []),
    ...(flags.delete ? (["delete"] as const) : []),
  ]);
}
