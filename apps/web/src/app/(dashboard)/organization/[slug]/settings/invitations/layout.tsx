/* @license Enterprise */

import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/settings/invitations");

export default function InvitationSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
