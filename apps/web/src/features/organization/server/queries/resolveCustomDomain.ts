import "server-only";

import { db } from "@hvelv/db";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

export type VerifiedCustomDomain = {
  id: string;
  slug: string;
  verified: boolean;
  notFoundUrl: string | null;
};

export async function resolveCustomDomain(
  slug: string,
): Promise<VerifiedCustomDomain | null> {
  const canonical = normalizeDomain(slug);
  const columns = {
    id: true,
    slug: true,
    verified: true,
    notFoundUrl: true,
  } as const;
  const row = await db.query.Domain.findFirst({
    columns,
    where: { slug: canonical, verified: true, archived: false },
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    verified: row.verified,
    notFoundUrl: row.notFoundUrl,
  };
}
