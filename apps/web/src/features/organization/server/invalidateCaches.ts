import "server-only";

import { db } from "@hvelv/db";

import { invalidateOrgMembers } from "@/features/auth/server";
import { MultiRegionS3Store } from "@/lib/storage/regionStore";
import { clearOrgClients } from "@/lib/storage/s3Client";

export async function invalidateCaches(organizationId: string): Promise<void> {
  MultiRegionS3Store.invalidateForOrganization(organizationId);
  clearOrgClients(organizationId);
  const members = await db.query.Member.findMany({
    columns: { userId: true },
    where: { organizationId },
  });
  await invalidateOrgMembers({
    userIds: members.map((member) => member.userId),
    organizationId,
    slug: null,
  });
}
