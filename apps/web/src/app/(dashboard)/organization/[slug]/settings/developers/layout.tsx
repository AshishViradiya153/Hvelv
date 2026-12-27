import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/developers");

export default function DevelopersSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
