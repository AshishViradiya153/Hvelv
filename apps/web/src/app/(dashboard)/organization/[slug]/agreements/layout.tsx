import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/agreements");

export default function AgreementsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
