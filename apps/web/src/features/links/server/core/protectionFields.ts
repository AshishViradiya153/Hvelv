import type { DbOrTx } from "@hvelv/db";

/** Fields whose change requires links:protection. Leaf module so the
 * service and the update core share one list without an import cycle. */
export const PROTECTION_FIELDS = [
  "password",
  "expiresAt",
  "emailProtected",
  "emailAuthenticated",
  "allowList",
  "denyList",
  "enableAllowList",
  "enableDenyList",
  "allowDownload",
  "enableScreenshotProtection",
  "enableScreenFencing",
  "enableAgreement",
  "agreementId",
  "enableWatermark",
  "watermarkConfigId",
  "watermarkConfigJson",
  "brandKitId",
  "viewerUploadEnabled",
  "viewerFolderUploadEnabled",
  "viewerManagePermissions",
  "dataroomNewContentPermissionPolicy",
  "pauseWhenMuted",
  "disablePlaybackSpeedChange",
  "disableFastForward",
  "audienceType",
  "groupId",
  "domainId",
  "key",
  "boardSectionIds",
  "viewerUploadRoomFolderId",
  "enableIndexFile",
] as const;

/** Protection fields whose effective value differs between the locked row
 * and the incoming input. boardSectionIds compares against current room
 * sections; everything else diffs against the row snapshot. */
export async function findTouchedProtection(args: {
  input: { [field: string]: unknown };
  existingLink: { [field: string]: unknown } & {
    linkType: string;
    agreementDocumentId: string | null;
  };
  linkId: string;
  tx: DbOrTx;
}): Promise<string[]> {
  const { input, existingLink, linkId, tx } = args;
  const prev: Record<string, unknown> = {
    ...existingLink,
    agreementId: existingLink.agreementDocumentId,
  };
  const touched = PROTECTION_FIELDS.filter((field) => {
    if (field === "boardSectionIds") return false;
    const next = input[field];
    return (
      next !== undefined &&
      JSON.stringify(next ?? null) !== JSON.stringify(prev[field] ?? null)
    );
  });
  if (
    input["boardSectionIds"] !== undefined &&
    existingLink.linkType === "DATAROOM_LINK"
  ) {
    const current = await (
      await import("@/features/datarooms/server")
    ).linkSectionIds(linkId, tx);
    const nextKey = [...((input["boardSectionIds"] as string[] | null) ?? [])]
      .sort()
      .join(",");
    if (nextKey !== [...current].sort().join(","))
      touched.push("boardSectionIds");
  }
  return touched;
}

/** Under-lock protection gate: returns the error to fail the update with,
 * or null when no protection field effectively changes. */
export async function protectionDiffError(args: {
  input: Record<string, unknown>;
  existingLink: Record<string, unknown> & {
    linkType: string;
    agreementDocumentId: string | null;
  };
  linkId: string;
  tx: DbOrTx;
}): Promise<{ code: "forbidden"; message: string } | null> {
  const touched = await findTouchedProtection(args);
  return touched.length > 0
    ? {
        code: "forbidden",
        message: `You do not have permission to update these fields: ${touched.join(", ")}`,
      }
    : null;
}
