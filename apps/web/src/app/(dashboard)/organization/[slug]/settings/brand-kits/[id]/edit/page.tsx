import type { Metadata } from "next";

import { EditBrandKitClient } from "@/features/organization";
import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/settings/brand-kits/${id}/edit`,
    { slug, id },
  );
}

export default async function EditBrandKitPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  return <EditBrandKitClient organizationSlug={slug} brandKitId={id} />;
}
