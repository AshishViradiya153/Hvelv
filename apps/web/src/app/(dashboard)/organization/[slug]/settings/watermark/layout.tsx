/* @license Enterprise */

import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/watermark");

export default function WatermarkSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
