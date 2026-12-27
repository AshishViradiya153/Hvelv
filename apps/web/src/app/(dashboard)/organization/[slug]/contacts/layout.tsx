import type { ReactNode } from "react";

import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const generateMetadata = makeOrgRouteMetadata("/contacts");

export default function ContactsLayout({ children }: { children: ReactNode }) {
  return children;
}
