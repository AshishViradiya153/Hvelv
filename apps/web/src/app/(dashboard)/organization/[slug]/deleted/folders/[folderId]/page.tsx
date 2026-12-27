import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { OrganizationPage } from "@/features/organization";
import { seedOrgDocumentsPage } from "@/features/organization/server";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; folderId: string }>;
}): Promise<Metadata> {
  const { slug, folderId } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/deleted/folders/${folderId}`,
    { slug, id: folderId },
  );
}

export default async function DeletedFolderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; folderId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ slug, folderId }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedOrgDocumentsPage({
    slug,
    activeFilter: "deleted",
    folderId,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <OrganizationPage />
    </QuerySeedHydration>
  );
}
