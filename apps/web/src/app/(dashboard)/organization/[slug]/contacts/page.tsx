import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedContactsPage } from "@/features/organization/server";
import { ContactsClient } from "@/features/sharing";

export default async function ContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedContactsPage({ slug, searchParams: sp });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <ContactsClient organizationSlug={slug} />
    </QuerySeedHydration>
  );
}
