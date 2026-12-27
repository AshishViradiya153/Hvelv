import type { Metadata } from "next";

import { AccountSecurityPage } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata(
  "/account/security",
  {},
);

export default function AccountSecurityRoute() {
  return <AccountSecurityPage />;
}
