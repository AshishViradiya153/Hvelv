import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { LinkDetailPage } from "@/features/links";
import { seedLinkDetailPage } from "@/features/organization/server";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; linkId: string }>;
}): Promise<Metadata> {
  const { slug, linkId } = await params;
  return generateOrgRouteMetadata(`/organization/${slug}/links/${linkId}`, {
    slug,
    linkId,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; linkId: string }>;
}) {
  const { slug, linkId } = await params;
  const seeds = await seedLinkDetailPage({ slug, linkId });

  return (
    <QuerySeedHydration seeds={seeds}>
      <LinkDetailPage
        key={`${slug}-${linkId}`}
        organizationSlug={slug}
        linkId={linkId}
      />
    </QuerySeedHydration>
  );
}
