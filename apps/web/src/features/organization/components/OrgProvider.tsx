"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import type { OrganizationId } from "@hvelv/shared/lib/ids";

import { hasAtLeastRole } from "@/features/auth";
import useOrganization from "@/features/organization/hooks/org/directory/useOrganization";
import {
  toOrgResolvedIdentity,
  type OrgResolvedIdentity,
} from "@/features/organization/shared/identity/organizationIdentity.ts";
import type { OrganizationWithAccess } from "@/lib/types/organization";

type OrgIdentityCtx = {
  organization: OrganizationWithAccess | undefined;
  slug: string;
  organizationId: OrganizationId | undefined;
  identity: OrgResolvedIdentity | undefined;
  userRole: OrganizationWithAccess["userRole"];
  can: (minRole: "owner" | "admin" | "member") => boolean;
};

type OrgStatusCtx = {
  isPending: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: ReturnType<typeof useOrganization>["refetch"];
};

type OrgCtx = OrgIdentityCtx & OrgStatusCtx;

const OrgIdentityContext = createContext<OrgIdentityCtx | null>(null);
const OrgStatusContext = createContext<OrgStatusCtx | null>(null);
const OrgContext = createContext<OrgCtx | null>(null);

export function OrgProvider({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const { organization, isPending, isFetching, error, refetch } =
    useOrganization({
      organizationSlug: slug,
      enabled: !!slug,
    });

  const userRole = organization?.userRole;
  const can = useCallback(
    (minRole: "owner" | "admin" | "member") =>
      hasAtLeastRole(userRole, minRole),
    [userRole],
  );
  const organizationId = organization?.id;
  const identity = useMemo(
    () => (organization ? toOrgResolvedIdentity(organization) : undefined),
    [organization],
  );

  const identityValue = useMemo(
    () => ({
      organization,
      slug,
      organizationId,
      identity,
      userRole,
      can,
    }),
    [organization, slug, organizationId, identity, userRole, can],
  );

  const statusValue = useMemo(
    () => ({ isPending, isFetching, error, refetch }),
    [isPending, isFetching, error, refetch],
  );

  const combined = useMemo(
    () => ({ ...identityValue, ...statusValue }),
    [identityValue, statusValue],
  );

  return (
    <OrgIdentityContext.Provider value={identityValue}>
      <OrgStatusContext.Provider value={statusValue}>
        <OrgContext.Provider value={combined}>{children}</OrgContext.Provider>
      </OrgStatusContext.Provider>
    </OrgIdentityContext.Provider>
  );
}

export function useOrgIdentity(): OrgIdentityCtx {
  const ctx = useContext(OrgIdentityContext);
  if (!ctx) throw new Error("useOrg must be used within OrgProvider");
  return ctx;
}

export function useOrg(): OrgCtx {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error("useOrg must be used within OrgProvider");
  return ctx;
}

export function useOptionalOrg(): OrgCtx | null {
  return useContext(OrgContext);
}

/** Identity-only readers must not re-render when org fetch status changes. */
export function useOptionalOrgIdentity(): OrgIdentityCtx | null {
  return useContext(OrgIdentityContext);
}
