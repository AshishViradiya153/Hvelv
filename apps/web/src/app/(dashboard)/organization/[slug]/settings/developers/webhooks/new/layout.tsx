/* @license Enterprise */

import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata(
  "/settings/developers/webhooks/new",
);

export default function NewDevelopersWebhookLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
