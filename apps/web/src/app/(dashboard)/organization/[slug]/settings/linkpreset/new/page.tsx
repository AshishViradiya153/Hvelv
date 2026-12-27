import { NewLinkPresetClient } from "@/features/links";
import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata(
  "/settings/linkpreset/new",
);

export default async function NewLinkPresetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <NewLinkPresetClient organizationSlug={slug} />;
}
