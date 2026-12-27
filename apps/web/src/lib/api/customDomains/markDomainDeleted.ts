import "server-only";

import { and, db, eq } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";

import { removeDomainFromVercel } from "./removeDomainFromVercel";

export async function markDomainAsDeleted({
  domain,
  organizationId,
}: {
  domain: string;
  organizationId: string;
}) {
  // Vercel removal is best-effort; the DB archive is the source of truth
  // and its failure must propagate so the caller does not report success
  // for a domain that is still live.
  await removeDomainFromVercel(domain).catch((e: unknown) => {
    console.warn(e, "at domain delete markDomainAsDeleted");
  });
  await db
    .update(Domain)
    // Clear primary atomically: an archived primary breaks the invariant
    // until the async reassignment lands.
    .set({ archived: true, primary: false })
    .where(
      and(eq(Domain.organizationId, organizationId), eq(Domain.slug, domain)),
    );
}
