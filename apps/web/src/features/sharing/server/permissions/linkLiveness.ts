import "server-only";

import { sql, type SQL, type SQLWrapper } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";

import { andAll, orAll } from "@/lib/db/sqlPredicates";

/** Link-permission contract: archived, inactive or expired links, and links
 *  on an archived domain, are not found by reads or writes alike. */
export function activeLinkPredicate(t: {
  isArchived: SQLWrapper;
  isActive: SQLWrapper;
  expiresAt: SQLWrapper;
  domainId: SQLWrapper;
}): SQL {
  return andAll(
    sql`${t.isArchived} = false`,
    sql`${t.isActive} = true`,
    sql`(${t.expiresAt} is null or ${t.expiresAt} > ${new Date()})`,
    orAll(
      sql`${t.domainId} is null`,
      sql`exists (select 1 from ${Domain} where ${Domain.id} = ${t.domainId} and ${Domain.archived} = false)`,
    ),
  );
}
