import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { env } from "@/lib/env";

import {
  parseVercelJson,
  vercelDomainOutcomeSchema,
  type VercelDomainOutcome,
} from "./domainValidation";
import { vercelResponseMatchesDomain } from "./vercelResponseMatch";

const getVercelDomainResponse = async (
  domain: string,
): Promise<VercelDomainOutcome> => {
  const res = await fetch(
    `https://api.vercel.com/v9/projects/${env.PROJECT_ID_VERCEL}/domains/${domain.toLowerCase()}?teamId=${env.TEAM_ID_VERCEL}`,
    {
      method: "GET",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
        "Content-Type": "application/json",
      },
    },
  );
  return parseVercelJson(res, vercelDomainOutcomeSchema);
};

export const getDomainResponse = async (
  domain: string,
): Promise<VercelDomainOutcome> => {
  // Exact-match only: a verified wildcard response for the apex must
  // never grant verification to a distinct subdomain slug.
  const cleaned = normalizeDomain(domain);
  const json = await getVercelDomainResponse(cleaned);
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
