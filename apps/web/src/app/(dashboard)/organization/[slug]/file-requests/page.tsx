import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedFileRequestsPage } from "@/features/organization/server";
import { FileRequestsClient } from "@/features/sharing";

export default async function FileRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedFileRequestsPage({ slug, searchParams: sp });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <FileRequestsClient />
    </QuerySeedHydration>
  );
}
