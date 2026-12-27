import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { Workspace } from "@/features/datarooms";
import { seedRoomDocumentsPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string; folderId: string }>;
}): Promise<Metadata> {
  const { slug, id, folderId } = await params;
  return routeMetadata(
    `/organization/${slug}/datarooms/${id}/deleted/folders/${folderId}`,
    { slug, id, folderId },
  );
}

export default async function DeletedRoomFolderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string; folderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug, id, folderId }, sp] = await Promise.all([
    params,
    searchParams,
  ]);

  const cacheSeeds = await seedRoomDocumentsPage({
    slug,
    dataroomId: id,
    activeFilter: "deleted",
    folderId,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <Workspace />
    </QuerySeedHydration>
  );
}
