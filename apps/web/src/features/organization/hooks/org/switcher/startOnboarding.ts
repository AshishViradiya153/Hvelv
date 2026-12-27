"use client";

import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { toast } from "sonner";

import type { OrganizationRow } from "@hvelv/stripe/catalog";

import { clearOnboard } from "@/features/billing";
import { finishNav, startNav } from "@/lib/navigation/navigationProgress";
import type { OrgSummary } from "@/lib/types/organization";

import { activateOrg } from "./activateOrg";

const ONBOARDING_PATH = "/welcome/onboarding";
const FAILURE_MESSAGE = msg`Failed to open organization onboarding`;

export function toOrgGateRows(organizations: OrgSummary[]): OrganizationRow[] {
  return organizations.map((org) => ({
    id: org.id,
    slug: org.slug,
    role: org.role,
    subscription: org.subscription
      ? {
          status: org.subscription.status,
          planKey: org.subscription.planKey ?? null,
        }
      : null,
  }));
}

export async function startOnboarding(
  organizationId: string,
  i18n: I18n,
  opts?: { clearProgress?: boolean | undefined },
): Promise<boolean> {
  if (opts?.clearProgress !== false) {
    clearOnboard();
  }
  startNav();

  const failureMessage = i18n._(FAILURE_MESSAGE);

  try {
    const activated = await activateOrg(organizationId, failureMessage);
    if (!activated) {
      finishNav();
      return false;
    }
    window.location.replace(ONBOARDING_PATH);
    return true;
  } catch (err) {
    finishNav();
    toast.error(err instanceof Error ? err.message : failureMessage);
    return false;
  }
}
