import { Suspense } from "react";
import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { ResetPasswordClient } from "./ResetPasswordClient";

export const metadata: Metadata = generateRouteMetadata("/reset-password");

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordClient />
    </Suspense>
  );
}
