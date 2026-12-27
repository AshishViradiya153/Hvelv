import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { Workspace } from "@/features/datarooms";
import { seedRoomDocumentsPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/downloads`, {
    slug,
    id,
  });
}

export default async function DownloadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedRoomDocumentsPage({
    slug,
    dataroomId: id,
    activeFilter: "organization",
    folderId: null,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <Workspace />
    </QuerySeedHydration>
  );
}
