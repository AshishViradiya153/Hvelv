/* @license Enterprise */

import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/storage");

export default function StorageSettingsLayout({
  children,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  return children;
}
