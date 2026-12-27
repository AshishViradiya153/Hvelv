import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { DocumentDetailPage } from "@/features/documents";
import { seedDocumentDetailPage } from "@/features/organization/server";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return generateOrgRouteMetadata(`/organization/${slug}/${id}`, {
    slug,
    id,
  });
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const seeds = await seedDocumentDetailPage({
    slug,
    documentId: id,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={seeds}>
      <DocumentDetailPage
        key={`${slug}-${id}`}
        organizationSlug={slug}
        documentId={id}
      />
    </QuerySeedHydration>
  );
}
