import "server-only";

import { cache } from "react";

import { getServerSession } from "@/features/auth/server";
import {
  getOrganizationsForUser,
  getOrgByIdWithRole,
  serializeOrgForClient,
} from "@/features/content/server";
import type {
  OrganizationWithAccess,
  OrgSummary,
} from "@/lib/types/organization";

export type OrgLayoutSeed = {
  hasSession: boolean;
  userEmail: string | null;
  organization: OrganizationWithAccess | null;
  organizations: OrgSummary[];
  activeOrganizationId: string | null;
};

export const seedOrgLayout = cache(
  async (slug: string): Promise<OrgLayoutSeed> => {
    const session = await getServerSession();
    if (!session?.user.id) {
      return {
        hasSession: false,
        userEmail: null,
        organization: null,
        organizations: [],
        activeOrganizationId: null,
      };
    }

    const userId = session.user.id;
    const userEmail = session.user.email;
    const activeOrganizationId = session.session.activeOrganizationId ?? null;

    const organizations = await getOrganizationsForUser(userId);
    const membership = organizations.find(
      (organization) => organization.slug === slug,
    );

    if (!membership) {
      return {
        hasSession: true,
        userEmail,
        organization: null,
        organizations,
        activeOrganizationId,
      };
    }

    const profile = await getOrgByIdWithRole(membership.id, membership.role);

    return {
      hasSession: true,
      userEmail,
      organization: profile ? serializeOrgForClient(profile) : null,
      organizations,
      activeOrganizationId,
    };
  },
);

export const seedOrganizationsShell = cache(async (): Promise<OrgSummary[]> => {
  const session = await getServerSession();
  if (!session?.user.id) return [];
  return getOrganizationsForUser(session.user.id);
});
