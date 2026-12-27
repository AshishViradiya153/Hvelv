import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata(
  "/settings/dataroom-new-files",
);

export default function DataroomNewFilesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
