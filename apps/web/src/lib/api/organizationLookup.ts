import "server-only";

import { db } from "@hvelv/db";

/** The org metadata blob row, or undefined; one home for the relational query. */
export async function getOrgMetadata(organizationId: string) {
  return db.query.Organization.findFirst({
    columns: { metadata: true },
    where: { id: organizationId },
  });
}

/** Org identity columns used by billing/notification contexts. */
export async function getOrganizationIdentity(organizationId: string) {
  return db.query.Organization.findFirst({
    columns: { id: true, slug: true, name: true },
    where: { id: organizationId },
  });
}
