import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/linkpreset");

export default function LinkPresetSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
