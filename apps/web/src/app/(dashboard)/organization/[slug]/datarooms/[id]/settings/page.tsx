import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { SettingsPageClient } from "@/features/datarooms";
import { seedDataroomAccessPage } from "@/features/organization/server";

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedDataroomAccessPage({
    slug,
    dataroomId: id,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <SettingsPageClient />
    </QuerySeedHydration>
  );
}
