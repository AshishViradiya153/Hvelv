import type { ReactNode } from "react";
import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata("/account/profile", {});

export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
