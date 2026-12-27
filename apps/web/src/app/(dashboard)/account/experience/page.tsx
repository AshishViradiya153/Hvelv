import type { Metadata } from "next";

import { AccountExperiencePage } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata(
  "/account/experience",
  {},
);

export default function AccountExperienceRoute() {
  return <AccountExperiencePage />;
}
