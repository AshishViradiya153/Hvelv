import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/brand-kits");

export default function BrandKitsSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
