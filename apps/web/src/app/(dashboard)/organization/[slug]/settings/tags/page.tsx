import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedTagsPage } from "@/features/organization/server";
import { TagsPageClient } from "@/features/tags";

export default async function SettingsTagsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cacheSeeds = await seedTagsPage({ slug });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <TagsPageClient organizationSlug={slug} />
    </QuerySeedHydration>
  );
}
