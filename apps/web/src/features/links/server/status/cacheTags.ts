import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";

import {
  afterCommit,
  and,
  db,
  eq,
  exists,
  inArray,
  isNull,
  sql,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { Domain, Link } from "@hvelv/db/schema";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { processSlug } from "@/features/links/shared/utils/linkSlugValidation.ts";
import { andAll } from "@/lib/db/sqlPredicates";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import { isUuid } from "@/lib/utils/isUuid";

/** Truly global tag: only for changes that affect every organization.
 * Org-scoped writes must use `linkDataTag(organizationId)` instead. */
export const LINK_DATA_CACHE_TAG = "get-link-data";

/** Org-scoped viewer payload tag. Every org has its own bucket. */
export function linkDataTag(organizationId: string): string {
  return `link-data:org:${organizationId}`;
}

/** Revalidate only one organization's cached link payloads. */
export function revalidateOrgLinkData(organizationId: string): void {
  try {
    revalidateTag(linkDataTag(organizationId), { expire: 0 });
  } catch (error) {
    // A failed invalidation must not turn a committed mutation into an error;
    // report it so the stale payload is visible in observability.
    reportBackgroundFailure("revalidateOrgLinkData", error, {
      organizationId,
    });
  }
}

export function canonicalLookupKey(key: string): string {
  return processSlug(key) ?? key;
}

/** The tag a viewer lookup is cached under, from its input alone.
 * Domain is normalized (www-stripped) so host forms tag identically. */
export function linkLookupTag(
  lookup: { slugOrId: string } | { domain: string; key: string },
): string {
  return "slugOrId" in lookup
    ? `link-data:${isUuid(lookup.slugOrId) ? lookup.slugOrId.toLowerCase() : canonicalLookupKey(lookup.slugOrId)}`
    : `link-data:${normalizeDomain(lookup.domain)}/${canonicalLookupKey(lookup.key)}`;
}

/** Only the owner id is needed to tag a cache entry; keep this query light. */
async function findLinkOrg(buildWhere: (t: typeof Link) => SQL) {
  const row = await db.query.Link.findFirst({
    columns: { organizationId: true },
    where: { RAW: (t) => buildWhere(t) },
  });
  return row?.organizationId ?? null;
}

export const linkBySlugWhere =
  (slugOrId: string) =>
  (t: typeof Link): SQL => {
    if (isUuid(slugOrId)) return eq(t.id, slugOrId);
    return andAll(
      // Case-insensitive: legacy mixed-case minted keys must still resolve.
      sql`lower(normalize(${t.key}, NFC)) = ${canonicalLookupKey(slugOrId).normalize("NFC").toLowerCase()}`,
      isNull(t.domainId),
    );
  };

export const linkByDomainKeyWhere =
  (domain: string, key: string) =>
  (t: typeof Link): SQL =>
    andAll(
      sql`lower(normalize(${t.key}, NFC)) = ${canonicalLookupKey(key).normalize("NFC").toLowerCase()}`,
      exists(
        db
          .select({ one: sql`1` })
          .from(Domain)
          .where(
            and(
              eq(Domain.slug, normalizeDomain(domain)),
              eq(Domain.verified, true),
              eq(Domain.archived, false),
              eq(Domain.id, t.domainId),
            ),
          ),
      ),
    );

/** Cache tags are fixed when `unstable_cache` writes an entry, so resolve the
 * owner before creating the cached function. Only the first miss hits the DB. */
export const loadLinkOrgBySlug = (slugOrId: string) =>
  unstable_cache(
    (value: string) => findLinkOrg(linkBySlugWhere(value)),
    ["get-link-data:org-by-id-or-key"],
    {
      revalidate: 30,
      tags: [LINK_DATA_CACHE_TAG, linkLookupTag({ slugOrId })],
    },
  )(slugOrId);

export const loadLinkOrgByDomainKey = (domain: string, key: string) =>
  unstable_cache(
    async (domainValue: string, keyValue: string) => {
      // Bind to the canonical domain record: deterministic and index-seekable.
      const canonical = normalizeDomain(domainValue);
      const domainRow = await db.query.Domain.findFirst({
        columns: { id: true },
        where: { slug: canonical, verified: true, archived: false },
      });
      if (!domainRow) return null;
      return findLinkOrg((t) =>
        andAll(
          linkByDomainKeyWhere(domainValue, keyValue)(t),
          eq(t.domainId, domainRow.id),
        ),
      );
    },
    ["get-link-data:org-by-domain-key"],
    {
      revalidate: 30,
      tags: [LINK_DATA_CACHE_TAG, linkLookupTag({ domain, key })],
    },
  )(domain, key);

/** Drop a link's cached payloads under its id, default-domain key and custom-domain key. */
function revalidateLinkTags(
  ...versions: Array<{
    id: string;
    key: string | null;
    domainSlug: string | null;
  }>
): void {
  const tags = new Set<string>();
  for (const link of versions) {
    tags.add(linkLookupTag({ slugOrId: link.id }));
    if (link.key) {
      tags.add(
        link.domainSlug
          ? linkLookupTag({ domain: link.domainSlug, key: link.key })
          : linkLookupTag({ slugOrId: link.key }),
      );
    }
  }
  try {
    for (const tag of tags) revalidateTag(tag, { expire: 0 });
  } catch (error) {
    reportBackgroundFailure("revalidateLinkTags", error);
  }
}

export async function revalidateLinks(
  client: DbOrTx,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  const rows = await client
    .select({ id: Link.id, key: Link.key, domainSlug: Domain.slug })
    .from(Link)
    .leftJoin(Domain, eq(Link.domainId, Domain.id))
    .where(inArray(Link.id, [...ids]));
  if (rows.length === 0) return;
  afterCommit(() => revalidateLinkTags(...rows));
}
