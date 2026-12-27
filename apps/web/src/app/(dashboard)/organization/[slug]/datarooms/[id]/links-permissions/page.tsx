import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedDataroomLinksPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import LinksPageClient from "./LinksPageClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(
    `/organization/${slug}/datarooms/${id}/links-permissions`,
    { slug, id },
  );
}

export default async function LinksPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, id } = await params;
  const urlParams = await searchParams;

  const cacheSeeds = await seedDataroomLinksPage({
    slug,
    dataroomId: id,
    searchParams: urlParams,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <LinksPageClient />
    </QuerySeedHydration>
  );
}
