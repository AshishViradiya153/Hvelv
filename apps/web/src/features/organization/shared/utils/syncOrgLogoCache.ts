"use client";

import {
  orgQueryKey,
  ORGS_QUERY_KEY,
} from "@hvelv/shared/lib/orgSlugResolution";

import { setKeyData } from "@/lib/query/invalidation";
import type {
  OrganizationWithAccess,
  OrgSummary,
} from "@/lib/types/organization";

export function syncOrgLogoCache(
  organizationId: string,
  organizationSlug: string,
  logo: string | null,
): void {
  void setKeyData<OrganizationWithAccess>(
    orgQueryKey(organizationSlug),
    (current) => (current ? { ...current, logo } : current),
  );

  void setKeyData<OrgSummary[]>(ORGS_QUERY_KEY, (current) =>
    current?.map((org) => (org.id === organizationId ? { ...org, logo } : org)),
  );
}
