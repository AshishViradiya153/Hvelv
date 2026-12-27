import "server-only";

import { db } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";

type LinkGroupScope = {
  audienceType: string | null | undefined;
  groupId: string | null | undefined;
  organizationId?: string | null | undefined;
};

/** A GROUP link without a live group must fail closed, never fall back to GENERAL. */
async function linkGroupIsUnavailable(link: LinkGroupScope): Promise<boolean> {
  if (link.audienceType !== "GROUP") return false;
  if (!link.groupId) return true;
  // Without the org, a foreign group row would pass availability.
  if (!link.organizationId) return true;

  const group = await db.query.ViewerGroup.findFirst({
    columns: { archivedAt: true },
    where: { id: link.groupId, organizationId: link.organizationId },
  });
  return !group || Boolean(group.archivedAt);
}

export async function assertLinkGroupAvailable(
  link: LinkGroupScope,
): Promise<void> {
  if (await linkGroupIsUnavailable(link)) {
    throw new ApiError({
      code: "not_found",
      message: "Link is no longer available.",
    });
  }
}
