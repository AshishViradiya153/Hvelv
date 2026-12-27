import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { AgreementsClient } from "@/features/agreements";
import { seedAgreementsPage } from "@/features/organization/server";

export default async function AgreementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedAgreementsPage({ slug, searchParams: sp });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <AgreementsClient organizationSlug={slug} />
    </QuerySeedHydration>
  );
}
