import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { env } from "@/lib/env";

import {
  parseVercelJson,
  vercelDomainOutcomeSchema,
  type VercelDomainOutcome,
} from "./domainValidation";

export const addDomainToVercel = async (
  domain: string,
  {
    redirectToApex,
  }: {
    redirectToApex?: boolean | undefined;
  } = {},
): Promise<VercelDomainOutcome> => {
  const cleaned = normalizeDomain(domain);
  const res = await fetch(
    `https://api.vercel.com/v10/projects/${env.PROJECT_ID_VERCEL}/domains?teamId=${env.TEAM_ID_VERCEL}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: cleaned,
        ...(redirectToApex && {
          redirect: cleaned.replace(/^www\./, ""),
        }),
      }),
    },
  );
  return parseVercelJson(res, vercelDomainOutcomeSchema);
};
