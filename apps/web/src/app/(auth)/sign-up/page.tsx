import { Suspense } from "react";
import type { Metadata } from "next";

import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { SignUpClient } from "./SignUpClient";

export const metadata: Metadata = generateRouteMetadata("/sign-up");

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUpClient />
    </Suspense>
  );
}
