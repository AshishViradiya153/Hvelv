import type { ReactNode } from "react";
import type { Metadata } from "next";

import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { seedOrganizationsShell } from "@/features/organization/server";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata("/welcome/onboarding");

export default async function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  const organizations = await seedOrganizationsShell();

  return (
    <QuerySeedHydration seeds={{ [ORGS_QUERY_KEY]: organizations }}>
      {children}
    </QuerySeedHydration>
  );
}
