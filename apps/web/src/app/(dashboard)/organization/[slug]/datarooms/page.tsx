import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedRoomsList } from "@/features/organization/server";

import RoomsPageClient from "./RoomsPageClient";

export default async function RoomsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const tab = typeof sp["tab"] === "string" ? sp["tab"] : undefined;
  const isArchived = tab === "archive";

  const client = <RoomsPageClient slug={slug} />;

  if (!isArchived) return client;

  const cacheSeeds = await seedRoomsList({ slug, isArchived: true });
  return <QuerySeedHydration seeds={cacheSeeds}>{client}</QuerySeedHydration>;
}
