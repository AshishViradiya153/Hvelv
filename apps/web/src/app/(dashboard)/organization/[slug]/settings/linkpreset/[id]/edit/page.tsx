import type { Metadata } from "next";

import { EditLinkPresetClient } from "@/features/links";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/settings/linkpreset/${id}/edit`,
    { slug, id },
  );
}

export default async function EditLinkPresetPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  return <EditLinkPresetClient organizationSlug={slug} linkPresetId={id} />;
}
