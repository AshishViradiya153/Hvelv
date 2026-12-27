import "server-only";

import { cache } from "react";

import { db, type MemberRole } from "@hvelv/db";
import { asOrganizationId } from "@hvelv/shared/lib/ids";

import { redis } from "@/lib/redis";
import type { OrgSubscription, OrgSummary } from "@/lib/types/organization";
import { singleflight } from "@/lib/utils/async/singleflight";

const ORG_REFS_TTL_SEC = 60;

function orgRefsKey(userId: string): string {
  return `Hvelv:orgRefs:${userId}`;
}

/** React `cache()`-shared per request. */
export const getOrganizationsForUser = cache(
  async (userId: string): Promise<OrgSummary[]> => {
    const memberships = await db.query.Member.findMany({
      columns: { role: true },
      where: { userId },
      orderBy: { createdAt: "asc", id: "asc" },
      with: {
        Organization: {
          columns: {
            id: true,
            name: true,
            slug: true,
            logo: true,
          },
          with: {
            OrgSubscriptions: {
              columns: {
                plan: true,
                status: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((membership) => {
      const org = membership.Organization;
      const sub = org.OrgSubscriptions ?? null;
      const subscription: OrgSubscription | null = sub
        ? {
            planKey: sub.plan ?? null,
            status: sub.status,
          }
        : null;

      return {
        id: asOrganizationId(org.id),
        name: org.name,
        slug: org.slug,
        logo: org.logo,
        role: membership.role as MemberRole,
        subscription,
      };
    });
  },
);

const listUserOrganizationRefs = cache(
  async (userId: string): Promise<Array<{ id: string; slug: string }>> => {
    const memberships = await db.query.Member.findMany({
      columns: { id: true },
      where: { userId },
      orderBy: { createdAt: "asc", id: "asc" },
      with: {
        Organization: {
          columns: { id: true, slug: true },
        },
      },
    });

    return memberships.map((membership) => ({
      id: membership.Organization.id,
      slug: membership.Organization.slug,
    }));
  },
);

async function listOrgRefsCached(
  userId: string,
): Promise<Array<{ id: string; slug: string }>> {
  return singleflight(`orgRefs:${userId}`, async () => {
    if (redis) {
      try {
        const cached = await redis.get<Array<{ id: string; slug: string }>>(
          orgRefsKey(userId),
        );
        if (cached) return cached;
      } catch {
        // Redis read failure is not fatal; fall through to the DB.
      }
    }

    const refs = await listUserOrganizationRefs(userId);

    if (redis) {
      try {
        await redis.set(orgRefsKey(userId), refs, {
          ex: ORG_REFS_TTL_SEC + Math.floor(Math.random() * 10),
        });
      } catch {
        // Failed cache write only costs the next read a miss.
      }
    }

    return refs;
  });
}

export async function invalidateOrgRefs(userId: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(orgRefsKey(userId));
  } catch {
    // Failed delete is harmless: the TTL expires the entry anyway.
  }
}

export const getOrgRefs = listOrgRefsCached;
