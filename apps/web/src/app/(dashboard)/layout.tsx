/* @license Enterprise */
import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";

import { DashboardShell } from "@/components/layouts";
import { AppProviders } from "@/components/providers/AppProviders";
import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { SeedReadyBridge } from "@/components/providers/SeedReadyBridge";
import { getServerSession } from "@/features/auth/server";
import { CheckoutUpgradeDialog } from "@/features/billing";
import { seedOrganizationsShell } from "@/features/organization/server";
import { readUiPreferences } from "@/lib/user-preferences/uiPreferencesCookie";

/** Keep the cached session check on the critical path: invalid sessions need a real 3xx before any fallback. */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [session, uiPreferences] = await Promise.all([
    getServerSession(),
    readUiPreferences(),
  ]);
  if (!session?.user) redirect("/log-in");

  const orgs = await seedOrganizationsShell();

  return (
    <AppProviders mode="dashboard" uiPreferences={uiPreferences}>
      <DashboardShell seedReady={false}>
        <QuerySeedHydration seeds={{ [ORGS_QUERY_KEY]: orgs }}>
          <SeedReadyBridge />
          <CheckoutUpgradeDialog>{children}</CheckoutUpgradeDialog>
        </QuerySeedHydration>
      </DashboardShell>
    </AppProviders>
  );
}
