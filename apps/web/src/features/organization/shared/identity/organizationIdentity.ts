type OrgUrlIdentity = {
  slug: string;
};

type OrgActionIdentity = {
  organizationId: string;
};

export type OrgResolvedIdentity = OrgUrlIdentity &
  OrgActionIdentity & {
    name: string;
  };

export function toOrgResolvedIdentity(org: {
  id: string;
  slug: string;
  name: string;
}): OrgResolvedIdentity {
  return {
    organizationId: org.id,
    slug: org.slug,
    name: org.name,
  };
}

export function requireOrganizationId(
  organizationId: string | null | undefined,
): string {
  if (!organizationId) {
    throw new Error("organizationId is required for org-scoped actions");
  }
  return organizationId;
}

export function organizationDashboardPath(
  slug: string,
  ...segments: Array<string | null | undefined>
): string {
  const rest = segments.filter((s): s is string => Boolean(s && s.length > 0));
  return rest.length > 0
    ? `/organization/${slug}/${rest.join("/")}`
    : `/organization/${slug}`;
}

export function organizationDisplayName(
  org: { name: string } | null | undefined,
): string {
  return org?.name.trim() || "";
}

/** Title-cases uniform-case names only ("google" → "Google"). */
export function formatOrgDisplayName(
  name: string | null | undefined,
): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();
  // No cased characters, or mixed case → trust the stored value.
  if (lower === upper || (trimmed !== lower && trimmed !== upper)) {
    return trimmed;
  }
  return lower
    .split(/(\s+)/)
    .map((part) =>
      part.length === 0 || /^\s+$/.test(part)
        ? part
        : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join("");
}
