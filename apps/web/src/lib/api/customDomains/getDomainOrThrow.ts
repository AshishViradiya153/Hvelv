import "server-only";

import { db } from "@hvelv/db";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { ApiError } from "@/lib/api/errors";

import { transformDomain } from "./transformDomain";

interface DomainOptions {
  organizationId: string;
  domain: string;
}

export async function getDomainOrThrow({
  organizationId,
  domain,
}: DomainOptions) {
  // Slugs are stored canonical (www-stripped): one exact lookup.
  const canonical = normalizeDomain(domain);
  const domainRecord = await db.query.Domain.findFirst({
    where: { slug: canonical, organizationId },
  });

  if (!domainRecord) {
    throw new ApiError({
      code: "not_found",
      message: "Domain not found",
    });
  }

  return transformDomain(domainRecord);
}
