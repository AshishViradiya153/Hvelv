type OrgRef = { id: string };

/** The session's active organization when still a member, else the first one. */
export function resolveActiveOrg<T extends OrgRef>(
  organizations: readonly T[],
  activeOrganizationId: string | null | undefined,
): T | undefined {
  const active = activeOrganizationId
    ? organizations.find(
        (organization) => organization.id === activeOrganizationId,
      )
    : undefined;
  return active ?? organizations[0];
}
