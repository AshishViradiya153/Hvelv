import "server-only";

import { db, eq, sql } from "@hvelv/db";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";
import { getApexDomain } from "@hvelv/shared/lib/registrableDomain";

import { orAll } from "@/lib/db/sqlPredicates";
import { env } from "@/lib/env";
import { isVercel } from "@/lib/env/envAccessors";

import { parseVercelJson, vercelDomainOutcomeSchema } from "./domainValidation";

/** Other subdomains (or the apex) still in use: remove from the Vercel project
 * only (v9). Otherwise remove from the whole team (v6). */
export const removeDomainFromVercel = async (domain: string) => {
  if (!isVercel() || !env.PROJECT_ID_VERCEL) {
    return {};
  }

  const apexDomain = getApexDomain(domain);
  const domains = await db.query.Domain.findMany({
    columns: { slug: true },
    where: {
      RAW: (t) =>
        orAll(
          eq(t.slug, apexDomain),
          sql`${t.slug} like ${`%.${escapeLikePattern(apexDomain)}`} escape '\\'`,
        ),
    },
  });

  if (domains.filter((d) => d.slug !== domain).length > 0) {
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${env.PROJECT_ID_VERCEL}/domains/${domain.toLowerCase()}?teamId=${env.TEAM_ID_VERCEL}`,
      {
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
        },
        method: "DELETE",
      },
    );
    return parseVercelJson(res, vercelDomainOutcomeSchema);
  }

  const res = await fetch(
    `https://api.vercel.com/v6/domains/${domain.toLowerCase()}?teamId=${env.TEAM_ID_VERCEL}`,
    {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
      },
      method: "DELETE",
    },
  );
  return parseVercelJson(res, vercelDomainOutcomeSchema);
};
