import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/file-requests");

export default function FileRequestsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
