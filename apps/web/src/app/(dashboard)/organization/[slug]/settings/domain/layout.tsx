import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/domain");

export default function DomainSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
