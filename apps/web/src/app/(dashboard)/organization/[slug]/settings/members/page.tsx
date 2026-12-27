/* @license Enterprise */
import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { AddMemberButton, MembersPageClient } from "@/features/organization";
import { seedMembersPage } from "@/features/organization/server";

export default async function SettingsMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cacheSeeds = await seedMembersPage({ slug, searchParams: sp });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <MembersPageClient organizationSlug={slug} addMember={AddMemberButton} />
    </QuerySeedHydration>
  );
}
