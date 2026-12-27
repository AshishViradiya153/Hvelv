import "server-only";

import { db, eq, sql } from "@hvelv/db";
import { Organization } from "@hvelv/db/schema";

import {
  parseOrgMetadata,
  stringifyOrgMetadata,
} from "@/features/organization/shared/utils/organizationMetadata";
import type { JsonObject } from "@/lib/types/jsonValue";

/** Read-modify-write of the metadata blob under a row lock, so writers never clobber each other. */
export async function mutateOrgMetadata(
  organizationId: string,
  mutate: (metadata: JsonObject) => void,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ metadata: string | null }>(
      sql`SELECT metadata FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`,
    );
    const row = rows[0];
    if (!row) return false;
    const metadata = parseOrgMetadata(row.metadata);
    mutate(metadata);
    await tx
      .update(Organization)
      .set({ metadata: stringifyOrgMetadata(metadata) })
      .where(eq(Organization.id, organizationId));
    return true;
  });
}
