/* @license Enterprise */
import { Suspense } from "react";

import { OnboardingPage, StepPlans } from "@/features/auth";
import { getServerSession } from "@/features/auth/server";
import { isBillingEnabled, loadTrialProbe } from "@/features/billing/server";

export default async function Page() {
  const billingEnabled = isBillingEnabled();
  const session = await getServerSession();
  const organizationId = session?.session.activeOrganizationId ?? null;

  const trial = organizationId ? await loadTrialProbe(organizationId) : null;
  const initialTrial =
    organizationId && trial ? { organizationId, trial } : undefined;

  return (
    <Suspense fallback={null}>
      <OnboardingPage
        renderPlansStep={StepPlans}
        billingEnabled={billingEnabled}
        initialTrial={initialTrial}
      />
    </Suspense>
  );
}
