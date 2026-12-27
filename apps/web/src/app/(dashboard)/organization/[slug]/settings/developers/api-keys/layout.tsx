import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata(
  "/settings/developers/api-keys",
);

export default function DevelopersApiKeysLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
