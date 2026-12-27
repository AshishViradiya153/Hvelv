import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { GroupDetailClient } from "@/features/datarooms";
import { seedGroupDetailPage } from "@/features/organization/server";

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; id: string; groupId: string }>;
}) {
  const { slug, groupId } = await params;
  const cacheSeeds = await seedGroupDetailPage({ slug, groupId });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <GroupDetailClient />
    </QuerySeedHydration>
  );
}
