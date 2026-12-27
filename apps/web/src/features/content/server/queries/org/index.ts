import "server-only";

import { db } from "@hvelv/db";
import { asOrganizationId } from "@hvelv/shared/lib/ids";

import { sanitizeOrgMetadata } from "@/features/organization";
import { getOrganizationRegion } from "@/lib/storage/s3Config";
import type {
  OrganizationSocialLinks,
  OrganizationWithAccess,
} from "@/lib/types/organization";

export type { OrganizationWithAccess } from "@/lib/types/organization";

const orgColumns = {
  id: true,
  slug: true,
  name: true,
  logo: true,
  description: true,
  brandUrl: true,
  socialLinks: true,
  metadata: true,
  timezone: true,
  createdAt: true,
} as const;

function toOrgWithAccess(
  organization: {
    id: string;
    slug: string;
    name: string;
    logo: string | null;
    description: string | null;
    brandUrl: string | null;
    socialLinks: unknown;
    metadata: string | null;
    timezone: string | null;
    createdAt: Date;
  },
  userRole?: OrganizationWithAccess["userRole"],
): OrganizationWithAccess {
  // Redact secret-bearing keys before metadata is serialized to any client /
  // embedded in RSC payloads.
  const metadata = sanitizeOrgMetadata(organization.metadata) ?? null;
  return {
    ...organization,
    id: asOrganizationId(organization.id),
    metadata,
    socialLinks: socialLinksOrNull(organization.socialLinks),
    userRole: userRole ?? null,
    region: getOrganizationRegion(organization.metadata),
  };
}

/** Org by id without a second membership lookup (role supplied by caller). */
function socialLinksOrNull(value: unknown): OrganizationSocialLinks | null {
  return value != null ? (value as OrganizationSocialLinks) : null;
}

export async function getOrgByIdWithRole(
  organizationId: string,
  userRole: OrganizationWithAccess["userRole"],
): Promise<OrganizationWithAccess | null> {
  const organization = await db.query.Organization.findFirst({
    columns: orgColumns,
    where: { id: organizationId },
  });
  if (!organization) return null;
  return toOrgWithAccess(organization, userRole);
}

export function serializeOrgForClient(
  organization: OrganizationWithAccess,
): OrganizationWithAccess {
  return {
    ...organization,
    createdAt:
      organization.createdAt instanceof Date
        ? organization.createdAt.toISOString()
        : organization.createdAt,
  };
}

export interface OrgViewerProfile {
  name: string;
  slug: string;
  description: string | null;
  brandUrl: string | null;
  socialLinks: OrganizationSocialLinks | null;
}

export async function getOrgProfileForViewer(
  organizationId: string,
): Promise<OrgViewerProfile | null> {
  const organization = await db.query.Organization.findFirst({
    columns: {
      name: true,
      slug: true,
      description: true,
      brandUrl: true,
      socialLinks: true,
    },
    where: { id: organizationId },
  });
  if (!organization) return null;
  return {
    name: organization.name,
    slug: organization.slug,
    description: organization.description,
    brandUrl: organization.brandUrl,
    socialLinks: socialLinksOrNull(organization.socialLinks),
  };
}
