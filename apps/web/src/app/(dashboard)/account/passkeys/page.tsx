import type { Metadata } from "next";

import { AccountPasskeysPage } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata(
  "/account/passkeys",
  {},
);

export default function AccountPasskeysRoute() {
  return <AccountPasskeysPage />;
}
