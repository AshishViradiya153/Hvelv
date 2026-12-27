import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/tags");

export default function TagsSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
