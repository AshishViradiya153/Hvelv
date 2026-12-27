import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

export const metadata: Metadata = generateRouteMetadata("/account/profile", {});

export default function AccountIndexPage() {
  redirect(accountRoutes.profile);
}
