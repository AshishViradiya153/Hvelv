import { Suspense } from "react";
import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { TwoFactorClient } from "./TwoFactorClient";

export const metadata: Metadata = generateRouteMetadata("/log-in/two-factor");

export default function TwoFactorPage() {
  return (
    <Suspense fallback={null}>
      <TwoFactorClient />
    </Suspense>
  );
}
