/* @license Enterprise */

import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/billing");

export default function BillingSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
