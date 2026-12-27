import "server-only";

import { NextRequest } from "next/server";

import { cleanDomain } from "@hvelv/shared/lib/domain";
import { isValidDomain } from "@hvelv/shared/lib/registrableDomain";

import { verifiedDomainClaimExists } from "@/lib/api/customDomains/domainValidation";
import { type DomainActorArgs } from "@/lib/api/handlers/domains/handlers";
import type { RouteParams } from "@/lib/api/routeParams";
import { discardResponseBody, fetchPublicUrl } from "@/lib/storage/safeFetch";

interface DomainValidateRouteParams extends RouteParams {
  domain: string;
}

async function hasSiteConfigured(domain: string): Promise<boolean> {
  try {
    const response = await fetchPublicUrl(`https://${domain}`, {
      method: "HEAD",
      timeoutMs: 3000,
    });
    discardResponseBody(response);
    return true;
  } catch {
    return false;
  }
}

export async function validateDomainCore(
  _request: NextRequest,
  _args: DomainActorArgs,
  params: DomainValidateRouteParams,
) {
  const domain = params.domain;

  if (!isValidDomain(domain)) {
    return {
      status: "invalid",
    };
  }

  const cleaned = cleanDomain(domain);
  const exists = await verifiedDomainClaimExists(cleaned);
  if (exists) {
    return {
      status: "conflict",
    };
  }

  const hasSite = await hasSiteConfigured(cleaned);
  if (hasSite) {
    return {
      status: "has site",
    };
  }

  return {
    status: "available",
  };
}
