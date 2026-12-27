import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { NotificationsClient } from "@/features/notifications";
import { seedNotificationsPage } from "@/features/organization/server";

export default async function NotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedNotificationsPage({ slug, searchParams: sp });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <NotificationsClient organizationSlug={slug} />
    </QuerySeedHydration>
  );
}
