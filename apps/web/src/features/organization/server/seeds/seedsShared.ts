import { hasAtLeastRole, isAdmin } from "@/features/auth";

import "server-only";

import { db } from "@hvelv/db";

import { getActorRoleForUser, getServerSession } from "@/features/auth/server";
import type { resolveLinkFacetFilters } from "@/features/content";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

import { loadRoomForRequestCached, type RoomRequestLoad } from "./shared";

export { requireUuidParam, type RoomRequestLoad } from "./shared";

/** Seeds enforce the same minimum role as the REST API; unresolvable actors fail closed. */
export async function seedActorMay(
  organizationId: string,
  minRole: "owner" | "admin" | "member" = "member",
): Promise<boolean> {
  const session = await getServerSession();
  if (!session?.user.id) return false;
  const role = await getActorRoleForUser(
    db,
    organizationId,
    session.user.id,
  ).catch(() => null);
  return hasAtLeastRole(role, minRole);
}

export function loadRoomForRequest(args: {
  slug: string;
  id: string;
}): Promise<RoomRequestLoad> {
  return loadRoomForRequestCached(args.slug, args.id);
}

export const TAB_ONLY_PARAMS: ReadonlySet<string> = new Set(["tab"]);

export type SeedLinkActor =
  | { failClosed: true }
  | {
      seedUserId: string | null;
      ownOnlyUserId: string | undefined;
      excludeDataRoomIds: string[] | undefined;
    };

/** Shared seed-side actor scoping for link lists (mirrors REST listLinks):
 * `exclusions` preserves each site's historical fetch gating. */
export async function resolveSeedLinkActor(
  organizationId: string,
  exclusions: "always" | "whenRestricted" | "never",
): Promise<SeedLinkActor> {
  const seedSession = await getServerSession();
  const seedUserId = seedSession?.user.id ?? null;
  const seedActorRole = seedUserId
    ? await getActorRoleForUser(db, organizationId, seedUserId).catch(
        () => null,
      )
    : null;
  if (seedUserId && !seedActorRole) return { failClosed: true };

  const restricted = !isAdmin(seedActorRole);
  const shouldFetch =
    exclusions === "always"
      ? Boolean(seedUserId)
      : exclusions === "whenRestricted"
        ? Boolean(seedUserId && restricted)
        : false;
  const excluded = shouldFetch
    ? (
        await db.query.dataRoomExcludedMember.findMany({
          columns: { dataRoomId: true },
          where: { userId: seedUserId as string },
        })
      ).map((row) => row.dataRoomId)
    : [];
  return {
    seedUserId,
    ownOnlyUserId: undefined,
    excludeDataRoomIds:
      restricted && excluded.length > 0 ? excluded : undefined,
  };
}

export type SeedFacetFilters = ReturnType<typeof resolveLinkFacetFilters>;

/** Shared first-page + facet args for seeded link lists. */
export function seedLinkFacetArgs(
  facetFilters: SeedFacetFilters,
  searchParams: URLSearchParams,
) {
  return {
    page: 1,
    perPage: 10,
    sort: tryParseColumnSortParam(searchParams.get("sort")),
    linkType: facetFilters.linkType,
    linkStatus: facetFilters.linkStatus,
    linkExpiration: facetFilters.linkExpiration,
    allowDownloadFilter: facetFilters.allowDownload,
    dataroomAudience: facetFilters.dataroomAudience,
    advancedFilters: facetFilters.advanced,
    allowListQuery: facetFilters.allowListQuery,
    blockListQuery: facetFilters.blockListQuery,
    domain: facetFilters.domain,
    isArchived: false,
  };
}
