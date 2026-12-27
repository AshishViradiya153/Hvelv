import { z } from "zod";

import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { env } from "@/lib/env";

import { parseVercelJson } from "./domainValidation";

const vercelConfigurationSchema = z
  .object({
    misconfigured: z.boolean().optional(),
    conflicts: z.array(z.unknown()).optional(),
  })
  .loose();

type VercelConfiguration = z.infer<typeof vercelConfigurationSchema>;

const getVercelConfigResponse = async (
  domain: string,
): Promise<VercelConfiguration> => {
  const res = await fetch(
    `https://api.vercel.com/v6/domains/${domain.toLowerCase()}/config?teamId=${env.TEAM_ID_VERCEL}`,
    {
      method: "GET",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.AUTH_BEARER_TOKEN}`,
        "Content-Type": "application/json",
      },
    },
  );
  return parseVercelJson(res, vercelConfigurationSchema);
};

export const getConfigResponse = async (domain: string) => {
  // Exact hostname config only; wildcard config must not speak for a slug.
  const cleaned = normalizeDomain(domain);
  return await getVercelConfigResponse(cleaned);
};
