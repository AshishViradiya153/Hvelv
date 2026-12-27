import { Suspense } from "react";
import type { Metadata } from "next";

import { AuthVerifyPageShell } from "@/features/auth";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { ResetVerifyClient } from "./ResetVerifyClient";

export const metadata: Metadata = generateRouteMetadata(
  "/reset-password/verify",
);

export default function PasswordResetVerifyPage() {
  return (
    <Suspense fallback={null}>
      <AuthVerifyPageShell>
        <ResetVerifyClient />
      </AuthVerifyPageShell>
    </Suspense>
  );
}
