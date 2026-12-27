import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { env } from "@/lib/env";

import { parseVercelJson, vercelDomainOutcomeSchema } from "./domainValidation";
import { vercelResponseMatchesDomain } from "./vercelResponseMatch";

export const verifyDomain = async (domain: string) => {
  const cleaned = normalizeDomain(domain);
  const res = await fetch(
    `https://api.vercel.com/v9/projects/${env.PROJECT_ID_VERCEL}/domains/${cleaned}/verify?teamId=${env.TEAM_ID_VERCEL}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
        "Content-Type": "application/json",
      },
    },
  );
  const json = await parseVercelJson(res, vercelDomainOutcomeSchema);
  // Same binding as the GET path: a wildcard/other-host payload never grants.
  if (!vercelResponseMatchesDomain(json, cleaned)) {
    return {
      ...json,
      verified: false,
      error: {
        code: "domain_mismatch",
        message: "Vercel response is for a different domain",
      },
    };
  }
  return json;
};
