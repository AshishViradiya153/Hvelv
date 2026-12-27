import { Suspense } from "react";
import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { ForgotPasswordClient } from "./ForgotPasswordClient";

export const metadata: Metadata = generateRouteMetadata("/forgot-password");

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordClient />
    </Suspense>
  );
}
