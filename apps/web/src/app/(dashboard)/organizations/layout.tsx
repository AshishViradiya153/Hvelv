import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata("/organizations");

export default function OrganizationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
