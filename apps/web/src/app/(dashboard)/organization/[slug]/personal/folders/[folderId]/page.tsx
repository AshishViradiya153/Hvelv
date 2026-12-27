import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { OrganizationPage } from "@/features/organization";
import {
  requirePersonalSpaceRoute,
  seedOrgDocumentsPage,
} from "@/features/organization/server";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; folderId: string }>;
}): Promise<Metadata> {
  const { slug, folderId } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/personal/folders/${folderId}`,
    {
      slug,
      id: folderId,
    },
  );
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; folderId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ slug, folderId }, sp] = await Promise.all([params, searchParams]);
  await requirePersonalSpaceRoute(slug);
  const cacheSeeds = await seedOrgDocumentsPage({
    slug,
    activeFilter: "organization",
    space: "personal",
    folderId,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <OrganizationPage />
    </QuerySeedHydration>
  );
}
