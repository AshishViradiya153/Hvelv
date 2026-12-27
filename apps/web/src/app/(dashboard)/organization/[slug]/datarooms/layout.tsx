import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/datarooms");

export default function RoomsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
