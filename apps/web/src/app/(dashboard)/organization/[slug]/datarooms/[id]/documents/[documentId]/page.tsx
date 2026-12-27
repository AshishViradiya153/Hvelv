import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { DocumentDetailPage } from "@/features/documents";
import { seedRoomDocDetail } from "@/features/organization/server";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

type RouteParams = {
  slug: string;
  id: string;
  documentId: string;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<Metadata> {
  const { slug, id, documentId } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/datarooms/${id}/documents/${documentId}`,
    { slug, id: documentId },
  );
}

export default async function Page({
  params,
}: {
  params: Promise<RouteParams>;
}) {
  const { slug, id, documentId } = await params;
  const seeds = await seedRoomDocDetail({
    slug,
    dataroomId: id,
    documentId,
  });

  return (
    <QuerySeedHydration seeds={seeds}>
      <DocumentDetailPage
        key={`${slug}-${id}-${documentId}`}
        organizationSlug={slug}
        documentId={documentId}
        dataroomId={id}
        dataroomScoped
      />
    </QuerySeedHydration>
  );
}
