import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { GroupsPageClient } from "@/features/datarooms";
import { seedDataroomGroupsPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/groups`, {
    slug,
    id,
  });
}

export default async function GroupsPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;

  const cacheSeeds = await seedDataroomGroupsPage({ slug, dataroomId: id });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <GroupsPageClient />
    </QuerySeedHydration>
  );
}
