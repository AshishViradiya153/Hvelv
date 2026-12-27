import "server-only";

import { db, type MemberRole } from "@hvelv/db";
import {
  asMemberId,
  asOrganizationId,
  asUserId,
  parseOrganizationId,
  type MemberId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  isNegativeEntry,
  membershipCache,
  singleflight,
  takeSnapshot,
  type CacheSource,
  type Snapshot,
} from "@/features/auth/server/session/gateway/membershipCache";

const orgColumns = {
  id: true,
  name: true,
  slug: true,
  metadata: true,
  timezone: true,
} as const;

export type OrgMembership = {
  memberId: MemberId;
  userId: UserId;
  organizationId: OrganizationId;
  role: MemberRole;
  organization: {
    id: OrganizationId;
    name: string;
    slug: string;
    metadata: string | null;
    timezone: string | null;
  };
};

type SlugLookup =
  | { kind: "ok"; membership: OrgMembership }
  | { kind: "org_missing" }
  | { kind: "not_member"; organizationId: OrganizationId };

export type ResolveMembershipInput = {
  userId: UserId;
  organizationId?: OrganizationId | string | null | undefined;
  slug?: string | null | undefined;
  fallbackOrganizationId?: OrganizationId | null | undefined;
  useFallback: boolean;
  authoritative?: boolean | undefined;
};

export type Membership =
  | {
      status: "ok";
      membership: OrgMembership;
      source?: CacheSource | undefined;
    }
  | { status: "org_missing" }
  | { status: "forbidden"; organizationId: OrganizationId }
  | { status: "missing_org_id" }
  | { status: "bad_request" };

async function findByOrganizationId(
  userId: UserId,
  organizationId: OrganizationId,
): Promise<OrgMembership | null> {
  const row = await db.query.Member.findFirst({
    columns: { id: true, role: true },
    where: { userId, organizationId },
    with: { Organization: { columns: orgColumns } },
  });

  if (!row) return null;

  return {
    memberId: asMemberId(row.id),
    userId,
    organizationId,
    role: row.role as MemberRole,
    organization: {
      ...row.Organization,
      id: asOrganizationId(row.Organization.id),
    },
  };
}

async function findBySlug(userId: UserId, slug: string): Promise<SlugLookup> {
  const org = await db.query.Organization.findFirst({
    columns: orgColumns,
    where: { slug },
    with: {
      Members: {
        columns: { id: true, role: true },
        where: { userId },
        limit: 1,
      },
    },
  });

  if (!org) return { kind: "org_missing" };

  const member = org.Members[0];
  if (!member)
    return { kind: "not_member", organizationId: asOrganizationId(org.id) };

  return {
    kind: "ok",
    membership: {
      memberId: asMemberId(member.id),
      userId,
      organizationId: asOrganizationId(org.id),
      role: member.role as MemberRole,
      organization: {
        id: asOrganizationId(org.id),
        name: org.name,
        slug: org.slug,
        metadata: org.metadata,
        timezone: org.timezone,
      },
    },
  };
}

type Cached<T> = { value: T; source: CacheSource };

/** Memory → Redis → DB, with singleflight per key and an authoritative path. */
async function loadCached<T>(opts: {
  key: (mode: "db" | "cache") => string;
  userId: string;
  authoritative?: boolean | undefined;
  /** `undefined` = miss; any returned T (including null) is a definitive hit. */
  readMemory: (snapshot: Snapshot) => T | undefined;
  readRedis: (snapshot: Snapshot) => Promise<T | undefined>;
  load: () => Promise<T>;
  cache: (value: T, snapshot: Snapshot) => void;
}): Promise<Cached<T>> {
  const snapshot = takeSnapshot();

  if (!opts.authoritative) {
    // Optimistic memory hit: version is refreshed in the background and the
    // entry's own TTL bounds staleness. No blocking Redis on the warm path.
    const hit = opts.readMemory(snapshot);
    if (hit !== undefined) {
      void membershipCache.readVersion(opts.userId, snapshot).catch(() => {});
      return { value: hit, source: "memory" };
    }
  } else {
    await membershipCache.readVersion(opts.userId, snapshot);
  }

  // Authoritative writes must never join a cache-backed flight.
  return singleflight(
    opts.key(opts.authoritative ? "db" : "cache"),
    async () => {
      if (opts.authoritative) {
        const value = await opts.load();
        opts.cache(value, snapshot);
        return { value, source: "miss" as const };
      }

      const hit = opts.readMemory(snapshot);
      if (hit !== undefined) return { value: hit, source: "memory" as const };

      const cached = await opts.readRedis(snapshot);
      if (cached !== undefined)
        return { value: cached, source: "redis" as const };

      const [value] = await Promise.all([
        opts.load(),
        membershipCache.readVersion(opts.userId, snapshot).catch(() => {}),
      ]);
      opts.cache(value, snapshot);
      return { value, source: "miss" as const };
    },
  );
}

async function byOrganizationId(
  userId: UserId,
  organizationId: OrganizationId,
  authoritative?: boolean,
): Promise<{ membership: OrgMembership | null; source: CacheSource }> {
  const { value, source } = await loadCached({
    key: (mode) => `resolve:id:${mode}:${userId}:${organizationId}`,
    userId,
    authoritative,
    readMemory: (snapshot) => {
      const hit = membershipCache.readMemoryOrg(
        userId,
        organizationId,
        snapshot,
      );
      if (!hit) return undefined;
      return isNegativeEntry(hit)
        ? null
        : {
            ...hit,
            memberId: asMemberId(hit.memberId),
            userId: asUserId(hit.userId),
            organizationId: asOrganizationId(hit.organizationId),
            organization: {
              ...hit.organization,
              id: asOrganizationId(hit.organization.id),
            },
          };
    },
    readRedis: async (snapshot) => {
      const hit = await membershipCache.redisByOrg(
        userId,
        organizationId,
        snapshot,
      );
      if (!hit) return undefined;
      return isNegativeEntry(hit)
        ? null
        : {
            ...hit,
            memberId: asMemberId(hit.memberId),
            userId: asUserId(hit.userId),
            organizationId: asOrganizationId(hit.organizationId),
            organization: {
              ...hit.organization,
              id: asOrganizationId(hit.organization.id),
            },
          };
    },
    load: () => findByOrganizationId(userId, organizationId),
    cache: (membership, snapshot) => {
      if (membership) {
        void membershipCache.set(membership, snapshot);
      } else {
        void membershipCache.setNegative(
          { userId, organizationId, slug: null, kind: "not_member" },
          snapshot,
        );
      }
    },
  });
  return { membership: value, source };
}

async function bySlug(
  userId: UserId,
  slug: string,
  authoritative?: boolean,
): Promise<SlugLookup & { source?: CacheSource | undefined }> {
  const { value, source } = await loadCached<SlugLookup>({
    key: (mode) => `resolve:slug:${mode}:${userId}:${slug}`,
    userId,
    authoritative,
    readMemory: (snapshot) => {
      const hit = membershipCache.readMemorySlug(userId, slug, snapshot);
      if (!hit) return undefined;
      if (isNegativeEntry(hit)) {
        if (hit.kind === "org_missing") return { kind: "org_missing" as const };
        return {
          kind: "not_member" as const,
          organizationId: hit.organizationId,
        };
      }
      return {
        kind: "ok" as const,
        membership: {
          ...hit,
          memberId: asMemberId(hit.memberId),
          userId: asUserId(hit.userId),
          organizationId: asOrganizationId(hit.organizationId),
          organization: {
            ...hit.organization,
            id: asOrganizationId(hit.organization.id),
          },
        },
      };
    },
    readRedis: async (snapshot) => {
      const hit = await membershipCache.redisBySlug(userId, slug, snapshot);
      if (!hit) return undefined;
      if (isNegativeEntry(hit)) {
        if (hit.kind === "org_missing") return { kind: "org_missing" as const };
        return {
          kind: "not_member" as const,
          organizationId: hit.organizationId,
        };
      }
      return {
        kind: "ok" as const,
        membership: {
          ...hit,
          memberId: asMemberId(hit.memberId),
          userId: asUserId(hit.userId),
          organizationId: asOrganizationId(hit.organizationId),
          organization: {
            ...hit.organization,
            id: asOrganizationId(hit.organization.id),
          },
        },
      };
    },
    load: () => findBySlug(userId, slug),
    cache: (result, snapshot) => {
      if (result.kind === "ok") {
        void membershipCache.set(result.membership, snapshot);
      } else {
        void membershipCache.setNegative(
          result.kind === "not_member"
            ? {
                userId,
                organizationId: result.organizationId,
                slug,
                kind: "not_member",
              }
            : { userId, slug, kind: "org_missing" },
          snapshot,
        );
      }
    },
  });
  return { ...value, source };
}

export async function resolveMembership(
  input: ResolveMembershipInput,
): Promise<Membership> {
  const organizationId = input.organizationId
    ? parseOrganizationId(input.organizationId)
    : undefined;
  // A present-but-unparseable id is a client bug, not a fallback case:
  // silently serving the active org on reads masks it and can return the
  // wrong org's data to buggy callers.
  if (input.organizationId && !organizationId) {
    return { status: "bad_request" };
  }
  const slug = input.slug?.trim();

  if (organizationId) {
    const { membership, source } = await byOrganizationId(
      input.userId,
      organizationId,
      input.authoritative,
    );
    if (membership) return { status: "ok", membership, source };
    return { status: "forbidden", organizationId };
  }

  if (slug) {
    const result = await bySlug(input.userId, slug, input.authoritative);
    if (result.kind === "org_missing") return { status: "org_missing" };
    if (result.kind === "not_member") {
      return { status: "forbidden", organizationId: result.organizationId };
    }
    return {
      status: "ok",
      membership: result.membership,
      source: result.source,
    };
  }

  if (input.useFallback) {
    const fallbackId = input.fallbackOrganizationId
      ? parseOrganizationId(input.fallbackOrganizationId)
      : undefined;
    if (!fallbackId) return { status: "missing_org_id" };
    const { membership, source } = await byOrganizationId(
      input.userId,
      fallbackId,
      input.authoritative,
    );
    if (membership) return { status: "ok", membership, source };
    return { status: "forbidden", organizationId: fallbackId };
  }

  return { status: "missing_org_id" };
}
