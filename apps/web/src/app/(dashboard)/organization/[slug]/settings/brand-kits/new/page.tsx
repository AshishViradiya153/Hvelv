import { NewBrandKitClient } from "@/features/organization";
import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata(
  "/settings/brand-kits/new",
);

export default async function NewBrandKitPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <NewBrandKitClient organizationSlug={slug} />;
}
