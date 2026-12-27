import type { ReactNode } from "react";

import { LayoutClient } from "@/features/organization";
import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

interface SettingsLayoutProps {
  children: ReactNode;
}

export const generateMetadata = makeOrgRouteMetadata("/settings");

export default function SettingsLayout({ children }: SettingsLayoutProps) {
  return <LayoutClient>{children}</LayoutClient>;
}
