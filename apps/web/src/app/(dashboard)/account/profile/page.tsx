import type { Metadata } from "next";

import { AccountProfilePage } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata("/account/profile", {});

export default function AccountProfileRoute() {
  return <AccountProfilePage />;
}
