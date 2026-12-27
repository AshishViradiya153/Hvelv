import "server-only";

import type { OrgSummary } from "@/lib/types/organization";

import { resolveActiveOrg } from "../../shared/identity/activeOrg";

type OrgRef = Pick<OrgSummary, "id" | "slug">;
function withOrgSlugInPath(pathname: string, slug: string): string {
  const match = pathname.match(/^\/organization\/([^/]+)(\/.*)?$/);
  if (!match) return pathname;
  return `/organization/${slug}${match[2] ?? ""}`;
}
function splitPathAndSearch(pathnameWithSearch: string): {
  path: string;
  search: string;
} {
  const q = pathnameWithSearch.indexOf("?");
  if (q === -1) return { path: pathnameWithSearch, search: "" };
  return {
    path: pathnameWithSearch.slice(0, q),
    search: pathnameWithSearch.slice(q),
  };
}
type WrongOrgSlugInput = {
  urlSlug: string;
  organizations: readonly OrgRef[];
  activeOrganizationId: string | null | undefined;
  pathnameWithSearch: string;
  isInvite: boolean;
  hasAccessibleOrganization: boolean;
};

/** The organization landing, with or without a trailing slash. */
function isOrgRootPath(path: string, slug: string): boolean {
  return path === `/organization/${slug}` || path === `/organization/${slug}/`;
}
export function resolveWrongOrgSlugRedirect({
  urlSlug,
  organizations,
  activeOrganizationId,
  pathnameWithSearch,
  isInvite,
  hasAccessibleOrganization,
}: WrongOrgSlugInput): string | null {
  if (hasAccessibleOrganization) return null;

  const { path, search } = splitPathAndSearch(pathnameWithSearch);

  // The invite landing is the organization root so a pending invitee can accept; descendant
  // routes render for a caller the server has not resolved.
  if (isInvite && isOrgRootPath(path, urlSlug)) return null;

  const ownsSlug = organizations.some(
    (organization) => organization.slug === urlSlug,
  );
  if (ownsSlug) return null;

  const target = resolveActiveOrg(organizations, activeOrganizationId);
  if (!target) return path === "/welcome" ? null : "/welcome";

  const next = withOrgSlugInPath(path, target.slug) + search;
  return next !== pathnameWithSearch ? next : null;
}
