"use client";

import { useParams, useSearchParams } from "next/navigation";

import { safeInviteFlag, useActiveOrganizationId } from "@/features/auth";
import { useOptionalOrg } from "@/features/organization/hooks/org/directory/useOrg";
import useOrganization from "@/features/organization/hooks/org/directory/useOrganization";
import useOrganizations from "@/features/organization/hooks/org/directory/useOrganizations";
import type {
  OrganizationWithAccess,
  OrgSummary,
} from "@/lib/types/organization";

export type ActiveOrganization = OrganizationWithAccess;

function fromOrgListItem(org: OrgSummary): ActiveOrganization {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    logo: org.logo,
    description: null,
    brandUrl: null,
    socialLinks: null,
    metadata: null,
    timezone: null,
    createdAt: "",
    userRole: org.role,
  };
}

export function useActiveOrganization() {
  const routeParams = useParams();
  let slug =
    routeParams["slug"] != null ? String(routeParams["slug"]) : undefined;
  const searchParams = useSearchParams();
  const { data: sessionActiveOrganizationId } = useActiveOrganizationId();
  const { organizations, isPending: organizationsIsPending } =
    useOrganizations();
  const orgContext = useOptionalOrg();
  const isInviteLink = safeInviteFlag(searchParams.get("invite"));

  if (!slug || slug === "current") {
    slug =
      searchParams.get("slug") || searchParams.get("organization") || undefined;
    if (slug === "current") slug = undefined;
  }

  const {
    organization: urlOrganization,
    isPending: urlIsPending,
    isFetching: urlIsFetching,
    error: urlError,
    refetch: urlRefetch,
  } = useOrganization({
    organizationSlug: slug || "",
    // Invite pages prove identity via useInviteContext; probing with only `invite=1` is unauthenticated enumeration.
    enabled: !!slug && !isInviteLink,
    invite: false,
  });

  if (orgContext && slug && orgContext.slug === slug) {
    return {
      activeOrganization: orgContext.organization ?? undefined,
      isPending: orgContext.isPending,
      isFetching: orgContext.isFetching,
      error: orgContext.error,
      refetch: orgContext.refetch,
    };
  }

  const listMatch = sessionActiveOrganizationId
    ? organizations.find((org) => org.id === sessionActiveOrganizationId)
    : undefined;
  const sessionOrganization = listMatch ? fromOrgListItem(listMatch) : null;

  const activeOrganization = slug ? urlOrganization : sessionOrganization;

  return {
    activeOrganization: activeOrganization || null,
    isPending: slug ? urlIsPending : organizationsIsPending,
    isFetching: slug ? urlIsFetching : false,
    error: slug ? urlError : null,
    refetch: slug ? urlRefetch : undefined,
  };
}
