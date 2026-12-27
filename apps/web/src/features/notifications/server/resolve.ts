import "server-only";

import { and, eq, inArray, notInArray, type DbOrTx } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import {
  dataRoom,
  dataRoomExcludedMember,
  Member,
  NotificationPreference,
} from "@hvelv/db/schema";

import { isAdmin } from "@/features/auth";
import { defaultEmailForKind } from "@/features/notifications/emailKinds";
import {
  resolveRoomAudienceScope,
  visibleRoomRecipientIds,
} from "@/features/notifications/server/audience";
import { resolveRoleHolderIds as resolvePermissionHolderIds } from "@/lib/api/roleHolders";

interface RecipientFilter {
  organizationId: string;
  dataRoomId: string | null;
  kind: NotificationKind;
  userIds: string[];
  actorUserId?: string | null | undefined;
}

/** One resolution for both channels: rows honour the in-app switch, mail does not. */
export interface RecipientAudience {
  /** In-app row recipients (the in-app preference is applied). */
  inApp: string[];
  /** Email candidates: same membership/room filters, in-app opt-out NOT applied.
   *  The sender applies the per-kind email preference. */
  email: string[];
}

const emptyAudience = (): RecipientAudience => ({ inApp: [], email: [] });

export async function orgMemberIdsFor(
  tx: DbOrTx,
  organizationId: string,
  candidates: string[],
): Promise<Set<string>> {
  const rows = await tx
    .select({ userId: Member.userId })
    .from(Member)
    .where(
      and(
        eq(Member.organizationId, organizationId),
        inArray(Member.userId, candidates),
      ),
    );
  return new Set(rows.map((row) => row.userId));
}

export async function filterRecipients(
  tx: DbOrTx,
  filter: RecipientFilter,
): Promise<RecipientAudience> {
  const candidates = [...new Set(filter.userIds)].filter(
    (id) => id && id !== filter.actorUserId,
  );
  if (candidates.length === 0) return emptyAudience();

  const [members, prefs, roomScope] = await Promise.all([
    // Central invariant: never notify a user who is not a current member.
    orgMemberIdsFor(tx, filter.organizationId, candidates),
    tx
      .select({
        userId: NotificationPreference.userId,
        inApp: NotificationPreference.inApp,
      })
      .from(NotificationPreference)
      .where(
        and(
          eq(NotificationPreference.organizationId, filter.organizationId),
          eq(NotificationPreference.kind, filter.kind),
          inArray(NotificationPreference.userId, candidates),
        ),
      ),
    resolveRoomAudienceScope(tx, {
      organizationId: filter.organizationId,
      dataRoomId: filter.dataRoomId,
      userIds: candidates,
    }),
  ]);
  // Fail closed on a missing/foreign room, exactly like the shared helper.
  if (filter.dataRoomId && !roomScope) return emptyAudience();

  // Email candidates skip only the in-app opt-out; room visibility still applies.
  const email = visibleRoomRecipientIds(
    candidates.filter((id) => members.has(id)),
    roomScope,
  );
  // SECURITY_ALERT ignores opt-out.
  const optedOut = new Set(
    filter.kind === "SECURITY_ALERT"
      ? []
      : prefs.filter((pref) => !pref.inApp).map((p) => p.userId),
  );
  return {
    inApp: email.filter((id) => !optedOut.has(id)),
    email,
  };
}

/** Email list for one notify call: inserted rows keep the existing dedupe
 *  gate, while users silenced only in-app have no row to dedupe against and
 *  are always queued (the send's idempotency key handles repeats). */
export function emailRecipientIdsFor(
  insertedUserIds: readonly string[],
  audience: RecipientAudience,
): string[] {
  const inserted = new Set(insertedUserIds);
  const inApp = new Set(audience.inApp);
  return audience.email.filter((id) => inserted.has(id) || !inApp.has(id));
}

interface EmailPreferenceRow {
  userId: string;
  email: boolean | null;
}

/** Missing pref row falls back to the kind's quiet default. */
function allowEmail(
  userIds: string[],
  rows: EmailPreferenceRow[],
  kind: NotificationKind,
): string[] {
  const fallback = defaultEmailForKind(kind);
  const byUser = new Map(rows.map((row) => [row.userId, row]));
  return userIds.filter((id) => byUser.get(id)?.email ?? fallback);
}

export async function emailRecipients(
  tx: DbOrTx,
  input: {
    organizationId: string;
    kind: NotificationKind;
    userIds: string[];
  },
): Promise<string[]> {
  const candidates = [...new Set(input.userIds)].filter(Boolean);
  if (candidates.length === 0) return [];

  const [members, rows] = await Promise.all([
    orgMemberIdsFor(tx, input.organizationId, candidates),
    tx
      .select({
        userId: NotificationPreference.userId,
        email: NotificationPreference.email,
      })
      .from(NotificationPreference)
      .where(
        and(
          eq(NotificationPreference.organizationId, input.organizationId),
          eq(NotificationPreference.kind, input.kind),
          inArray(NotificationPreference.userId, candidates),
        ),
      ),
  ]);
  return allowEmail(
    candidates.filter((id) => members.has(id)),
    rows,
    input.kind,
  );
}

export async function resolveOrgMemberIds(
  tx: DbOrTx,
  organizationId: string,
  dataRoomId?: string | null,
): Promise<string[]> {
  const excluded = dataRoomId
    ? (
        await tx
          .select({ userId: dataRoomExcludedMember.userId })
          .from(dataRoomExcludedMember)
          // Foreign org's room id must not filter this org.
          .innerJoin(
            dataRoom,
            eq(dataRoom.id, dataRoomExcludedMember.dataRoomId),
          )
          .where(
            and(
              eq(dataRoomExcludedMember.dataRoomId, dataRoomId),
              eq(dataRoom.organizationId, organizationId),
            ),
          )
      ).map((e) => e.userId)
    : [];

  // ALL-scope roles bypass room exclusion, here as in filterRecipients.
  let effectiveExcluded = excluded;
  if (excluded.length > 0) {
    const targets = await tx
      .select({ userId: Member.userId, role: Member.role })
      .from(Member)
      .where(
        and(
          eq(Member.organizationId, organizationId),
          inArray(Member.userId, excluded),
        ),
      );
    const allScoped = new Set(
      targets
        .filter((target) =>
          isAdmin(target.role as "owner" | "admin" | "member"),
        )
        .map((target) => target.userId),
    );
    effectiveExcluded = excluded.filter((id) => !allScoped.has(id));
  }

  const members = await tx
    .select({ userId: Member.userId })
    .from(Member)
    .where(
      and(
        eq(Member.organizationId, organizationId),
        effectiveExcluded.length > 0
          ? notInArray(Member.userId, effectiveExcluded)
          : undefined,
      ),
    );
  return [...new Set(members.map((m) => m.userId).filter(Boolean))];
}

export async function resolveAdminIds(
  tx: DbOrTx,
  organizationId: string,
  minRole: "owner" | "admin" = "admin",
): Promise<string[]> {
  return resolvePermissionHolderIds(tx, organizationId, minRole);
}
