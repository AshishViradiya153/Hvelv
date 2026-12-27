import { defined } from "@/lib/defined";

import "server-only";

import { asc, count, db, gt, gte, inArray, lte } from "@hvelv/db";
import { Link, Member, Organization, View } from "@hvelv/db/schema";

import { notifyUsers } from "@/features/notifications/server/notify";
import {
  encodeBody,
  type NotificationBodyKey,
} from "@/features/notifications/shared/bodies";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { getOrgLinksUrl } from "@/lib/utils/routes/orgLinkRoutes";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;
const BATCH_SIZE = 200;
interface Activation {
  hasLink: boolean;
  memberCount: number;
  hasView: boolean;
}
const NUDGE_BODY_KEYS = {
  "create-first-link": "onboardingCreateLink",
  "invite-teammate": "onboardingInvite",
  "share-first-link": "onboardingShareLink",
} as const satisfies Record<string, NotificationBodyKey>;

interface Nudge {
  key: keyof typeof NUDGE_BODY_KEYS;
  minAgeDays: number;
  deepLink: (slug: string) => string;
  satisfied: (state: Activation) => boolean;
}

const NUDGES: Nudge[] = [
  {
    key: "create-first-link",
    minAgeDays: 1,
    deepLink: (slug) => getOrgLinksUrl(slug),
    satisfied: (state) => state.hasLink,
  },
  {
    key: "invite-teammate",
    minAgeDays: 3,
    deepLink: (slug) => orgSettingsUrl(slug, "members"),
    satisfied: (state) => state.memberCount > 1,
  },
  {
    key: "share-first-link",
    minAgeDays: 7,
    deepLink: (slug) => getOrgLinksUrl(slug),
    satisfied: (state) => state.hasView,
  },
];
async function pendingNudgesBatch(
  orgs: Array<{
    id: string;
    slug: string | null;
    name: string | null;
    createdAt: Date;
  }>,
  now: Date,
): Promise<Map<string, Array<{ nudge: Nudge; admins: string[] }>>> {
  const out = new Map<string, Array<{ nudge: Nudge; admins: string[] }>>();
  if (orgs.length === 0) return out;

  const orgIds = orgs.map((o) => o.id);
  const [adminRows, linkRows, memberRows, viewRows] = await Promise.all([
    // Recipients are workspace admins/owners (members:invite holders).
    db
      .select({
        organizationId: Member.organizationId,
        userId: Member.userId,
      })
      .from(Member)
      .where(
        andAll(
          inArray(Member.organizationId, orgIds),
          inArray(Member.role, ["owner", "admin"]),
        ),
      ),
    db
      .selectDistinct({ organizationId: Link.organizationId })
      .from(Link)
      .where(inArray(Link.organizationId, orgIds)),
    db
      .select({
        organizationId: Member.organizationId,
        n: count(),
      })
      .from(Member)
      .where(inArray(Member.organizationId, orgIds))
      .groupBy(Member.organizationId),
    db
      .selectDistinct({ organizationId: View.organizationId })
      .from(View)
      .where(inArray(View.organizationId, orgIds)),
  ]);

  const adminsByOrg = new Map<string, string[]>();
  for (const r of adminRows) {
    if (!r.userId) continue;
    const list = adminsByOrg.get(r.organizationId) ?? [];
    if (!list.includes(r.userId)) list.push(r.userId);
    adminsByOrg.set(r.organizationId, list);
  }
  const hasLinkSet = new Set(linkRows.map((linkRow) => linkRow.organizationId));
  const hasViewSet = new Set(viewRows.map((viewRow) => viewRow.organizationId));
  const memberCountByOrg = new Map(
    memberRows.map((memberRow) => [memberRow.organizationId, memberRow.n]),
  );

  for (const org of orgs) {
    const ageDays = Math.floor(
      (now.getTime() - org.createdAt.getTime()) / DAY_MS,
    );
    const state: Activation = {
      hasLink: hasLinkSet.has(org.id),
      memberCount: memberCountByOrg.get(org.id) ?? 0,
      hasView: hasViewSet.has(org.id),
    };
    const pending = NUDGES.filter(
      (nudge) => ageDays >= nudge.minAgeDays && !nudge.satisfied(state),
    );
    const adminList = adminsByOrg.get(org.id) ?? [];
    if (pending.length > 0 && adminList.length > 0) {
      out.set(
        org.id,
        pending.map((nudge) => ({ nudge, admins: adminList })),
      );
    }
  }
  return out;
}

/** Activation nudges: one per org, only while the condition is unmet. */
export async function sendOnboardingNudges(now = new Date()): Promise<{
  sent: number;
  skipped: number;
  scanned: number;
}> {
  const cutoff = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
  let sent = 0;
  let skipped = 0;
  let scanned = 0;
  let cursor: string | undefined;
  // Keyset pagination so the tail is reachable.
  for (;;) {
    const orgs = await db
      .select({
        id: Organization.id,
        slug: Organization.slug,
        name: Organization.name,
        createdAt: Organization.createdAt,
      })
      .from(Organization)
      .where(
        andAll(
          gte(Organization.createdAt, cutoff),
          lte(Organization.createdAt, now),
          ...(cursor ? [gt(Organization.id, cursor)] : []),
        ),
      )
      .orderBy(asc(Organization.id))
      .limit(BATCH_SIZE);
    if (orgs.length === 0) break;
    cursor = defined(orgs[orgs.length - 1]).id;
    scanned += orgs.length;
    const pendingByOrg = await pendingNudgesBatch(orgs, now);
    const pairs = orgs.flatMap((org) =>
      (pendingByOrg.get(org.id) ?? []).map((pending) => ({ org, pending })),
    );
    const outcomes = await mapWithConcurrency(
      pairs,
      8,
      async ({ org, pending }) => {
        const { nudge, admins } = pending;
        const added = await notifyUsers(db, {
          organizationId: org.id,
          dataRoomId: null,
          kind: "ONBOARDING_NUDGE",
          userIds: admins,
          body: encodeBody(NUDGE_BODY_KEYS[nudge.key], {}),
          deepLink: nudge.deepLink(org.slug),
          dedupeKey: `onboarding:${org.id}:${nudge.key}`,
        });
        return added;
      },
    );
    for (const added of outcomes) {
      if (added > 0) sent += 1;
      else skipped += 1;
    }
    if (orgs.length < BATCH_SIZE) break;
  }
  return { sent, skipped, scanned };
}
