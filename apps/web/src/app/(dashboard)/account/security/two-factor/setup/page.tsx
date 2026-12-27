import type { Metadata } from "next";

import { AccountTwoFactorSetupPage } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata(
  "/account/security/two-factor/setup",
  {},
);

export default function AccountTwoFactorSetupRoute() {
  return <AccountTwoFactorSetupPage />;
}
