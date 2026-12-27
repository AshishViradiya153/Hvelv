import "server-only";

import {
  and,
  count,
  db,
  eq,
  gt,
  inArray,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { Invitation, Member, OrgSubscription } from "@hvelv/db/schema";

import type { SeatLimitCaps } from "@/features/billing/shared/subscriptions/seatLimits.ts";

export type SeatCounts = SeatLimitCaps;

/** Invitations that hold a seat: pending and unexpired, exactly as better-auth counts them. */
export function pendingInviteWhere(
  orgPredicate: SQL | undefined,
  now = new Date(),
) {
  return and(
    orgPredicate,
    eq(Invitation.status, "pending"),
    gt(Invitation.expiresAt, now),
  );
}

/** Live seat ledger; null without a subscription. Seatless orgs fail closed on Stripe
 * deployments (1/0), open when billing is disabled. Pass tx under a lock. */
export async function seatCountsTx(
  client: DbOrTx,
  organizationId: string,
): Promise<SeatCounts | null> {
  const [sub, memberRows, inviteRows] = await Promise.all([
    client.query.OrgSubscription.findFirst({
      columns: {
        seats: true,
        included: true,
        status: true,
        accessDeniedAt: true,
        suspendedAt: true,
      },
      where: { organizationId },
    }),
    client
      .select({ n: count() })
      .from(Member)
      .where(eq(Member.organizationId, organizationId)),
    client
      .select({ n: count() })
      .from(Invitation)
      .where(pendingInviteWhere(eq(Invitation.organizationId, organizationId))),
  ]);
  if (!sub) return null;
  return {
    seats: sub.seats,
    members: memberRows[0]?.n ?? 0,
    pendingInvites: inviteRows[0]?.n ?? 0,
    included: sub.included,
    status: sub.status,
    accessDenied: sub.accessDeniedAt != null || sub.suspendedAt != null,
  };
}

export async function seatCounts(
  organizationId: string,
): Promise<SeatCounts | null> {
  return seatCountsTx(db, organizationId);
}

export async function seatCountsBatchTx(
  client: DbOrTx,
  organizationIds: string[],
): Promise<Map<string, SeatCounts>> {
  const unique = [...new Set(organizationIds)];
  if (unique.length === 0) return new Map();

  const subs = await client
    .select({
      organizationId: OrgSubscription.organizationId,
      seats: OrgSubscription.seats,
      included: OrgSubscription.included,
      status: OrgSubscription.status,
      accessDeniedAt: OrgSubscription.accessDeniedAt,
      suspendedAt: OrgSubscription.suspendedAt,
    })
    .from(OrgSubscription)
    .where(inArray(OrgSubscription.organizationId, unique));
  if (subs.length === 0) return new Map();

  const subOrgIds = subs.map((s) => s.organizationId);
  const memberRows = await client
    .select({
      organizationId: Member.organizationId,
      n: count(),
    })
    .from(Member)
    .where(inArray(Member.organizationId, subOrgIds))
    .groupBy(Member.organizationId);

  const memberByOrg = new Map(
    memberRows.map((memberRow) => [memberRow.organizationId, memberRow.n]),
  );
  const inviteRows = await client
    .select({ organizationId: Invitation.organizationId, n: count() })
    .from(Invitation)
    .where(pendingInviteWhere(inArray(Invitation.organizationId, subOrgIds)))
    .groupBy(Invitation.organizationId);
  const invitesByOrg = new Map(
    inviteRows.map((inviteRow) => [inviteRow.organizationId, inviteRow.n]),
  );

  const out = new Map<string, SeatCounts>();
  for (const sub of subs) {
    out.set(sub.organizationId, {
      seats: sub.seats,
      members: memberByOrg.get(sub.organizationId) ?? 0,
      pendingInvites: invitesByOrg.get(sub.organizationId) ?? 0,
      included: sub.included,
      status: sub.status,
      accessDenied: sub.accessDeniedAt != null || sub.suspendedAt != null,
    });
  }
  return out;
}

// Re-export caps under the server-side seatCounts surface.
export {
  invitationLimitFor,
  invitationSlots,
  membershipLimitFor,
} from "@/features/billing/shared/subscriptions/seatLimits.ts";
