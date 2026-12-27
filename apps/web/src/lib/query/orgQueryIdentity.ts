"use client";

import { useOptionalOrgIdentity } from "@/features/organization/hooks/org/directory/useOrg";

export type OrgQueryIdentityInput = {
  organizationSlug?: string | null | undefined;
  organizationId?: string | null | undefined;
};

export type OrgQueryIdentity = {
  organizationSlug: string | undefined;
  organizationId: string | undefined;
};

function resolveOrgQueryIdentity(
  input: OrgQueryIdentityInput & {
    contextSlug?: string | null | undefined;
    contextOrganizationId?: string | null | undefined;
  },
): OrgQueryIdentity {
  const contextSlug = input.contextSlug?.trim() || undefined;
  const contextOrganizationId =
    input.contextOrganizationId?.trim() || undefined;
  const explicitId = input.organizationId?.trim() || undefined;
  let organizationSlug = input.organizationSlug?.trim() || undefined;
  let organizationId = explicitId;

  if (!explicitId) {
    // A caller that does not name an org means the org it is rendered under.
    organizationSlug = organizationSlug || contextSlug;
    // The context's id belongs to the context's org, so it is only usable
    // when the query is for that same org.
    if (
      organizationSlug &&
      contextSlug === organizationSlug &&
      contextOrganizationId
    ) {
      organizationId = contextOrganizationId;
    }
  } else if (contextOrganizationId && explicitId === contextOrganizationId) {
    organizationSlug = organizationSlug || contextSlug;
  }
  // An explicit foreign id must never be paired with the context slug: the
  // server resolves by id, so the key would label one org's data as
  // another's (and placeholder reuse could cross workspaces).

  return { organizationSlug, organizationId };
}

export function useOrgQueryIdentity(
  input: OrgQueryIdentityInput,
): OrgQueryIdentity {
  const organization = useOptionalOrgIdentity();
  return resolveOrgQueryIdentity({
    organizationSlug: input.organizationSlug,
    organizationId: input.organizationId,
    contextSlug: organization?.slug,
    contextOrganizationId: organization?.organizationId,
  });
}
