import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { OrganizationsClient } from "./OrganizationsClient";

export const metadata: Metadata = generateRouteMetadata("/organizations", {});

export default function OrganizationsPage() {
  return <OrganizationsClient />;
}
