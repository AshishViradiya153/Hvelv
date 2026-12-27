import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/members");

export default function MembersSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
