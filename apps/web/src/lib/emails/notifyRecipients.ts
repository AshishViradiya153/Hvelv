import {
  emailRecipients,
  orgMemberIdsFor,
} from "@/features/notifications/server/resolve";
import { resolveRoleHolderIds } from "@/lib/api/roleHolders";

import "server-only";

import { and, desc, eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import { LinkInvitationCampaign, Member, User } from "@hvelv/db/schema";

import {
  resolveRoomAudienceScope,
  visibleRoomRecipientIds,
} from "@/features/notifications/server/audience";

/** Kinded mail honours the per-kind switch; kindless callers must membership-filter upstream —
 * there is intentionally no unfiltered path. */
async function allowedEmailRecipients(
  tx: DbOrTx,
  input: {
    organizationId: string;
    kind: NotificationKind;
    userIds: string[];
  },
): Promise<string[]> {
  return emailRecipients(tx, {
    organizationId: input.organizationId,
    kind: input.kind,
    userIds: input.userIds,
  });
}

/** Viewer → member id for self-exclusion only, never authorization. */
export async function resolveViewActor(
  tx: DbOrTx,
  input: { organizationId: string; viewerEmail?: string | null | undefined },
): Promise<string | null> {
  const email = input.viewerEmail?.trim().toLowerCase();
  if (!email) return null;
  const row = await tx
    .select({ userId: Member.userId })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(
      and(
        eq(Member.organizationId, input.organizationId),
        sql`lower(${User.email}) = ${email}`,
      ),
    )
    .limit(1);
  return row[0]?.userId ?? null;
}

/** Organization slug with id fallback for deep links. */
export async function resolveOrgSlug(
  tx: DbOrTx,
  organizationId: string,
): Promise<string> {
  const org = await tx.query.Organization.findFirst({
    columns: { slug: true },
    where: { id: organizationId },
  });
  return org?.slug ?? organizationId;
}

async function loadLinkOwners(
  tx: DbOrTx,
  linkId: string,
  organizationId: string,
): Promise<{
  documentOwnerId?: string | null | undefined;
  dataRoomOwnerId?: string | null | undefined;
}> {
  const link = await tx.query.Link.findFirst({
    columns: { id: true },
    where: { id: linkId, organizationId },
    with: {
      document_documentId: { columns: { ownerId: true } },
      dataRoom: { columns: { ownerId: true } },
    },
  });
  return {
    documentOwnerId: link?.document_documentId?.ownerId,
    dataRoomOwnerId: link?.dataRoom?.ownerId,
  };
}

/** Link owner, senders and admins who are still members; never a whole-org blast. */
export async function resolveLinkAudience(
  tx: DbOrTx,
  input: { organizationId: string; linkId: string },
): Promise<string[]> {
  const [owners, senders, admins] = await Promise.all([
    loadLinkOwners(tx, input.linkId, input.organizationId),
    tx
      .select({ userId: LinkInvitationCampaign.sentByUserId })
      .from(LinkInvitationCampaign)
      .where(eq(LinkInvitationCampaign.linkId, input.linkId))
      .orderBy(desc(LinkInvitationCampaign.createdAt))
      .limit(10),
    resolveRoleHolderIds(tx, input.organizationId).then((userIds) =>
      userIds.map((userId) => ({ userId })),
    ),
  ]);

  const candidates = [
    ...new Set(
      [
        owners.documentOwnerId,
        owners.dataRoomOwnerId,
        ...senders.map((s) => s.userId),
        ...admins.map((a) => a.userId),
      ].filter((id): id is string => !!id),
    ),
  ];
  const memberSet = await orgMemberIdsFor(tx, input.organizationId, candidates);
  return candidates.filter((id) => memberSet.has(id));
}

export async function resolveLinkAudiencesBatch(
  tx: DbOrTx,
  links: Array<{ linkId: string; organizationId: string }>,
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (links.length === 0) return out;

  const orgIds = [...new Set(links.map((l) => l.organizationId))];
  const linkIds = links.map((l) => l.linkId);

  const [adminsRows, ownerRows, senderRows] = await Promise.all([
    (async () => {
      const rows: Array<{ organizationId: string; userId: string }> = [];
      for (const orgId of orgIds) {
        const ids = await resolveRoleHolderIds(tx, orgId);
        for (const userId of ids) rows.push({ organizationId: orgId, userId });
      }
      return rows;
    })(),
    tx.query.Link.findMany({
      columns: { id: true, organizationId: true },
      where: { id: { in: linkIds }, organizationId: { in: orgIds } },
      with: {
        document_documentId: { columns: { ownerId: true } },
        dataRoom: { columns: { ownerId: true } },
      },
    }),
    (async () => {
      const res = await tx.execute(
        sql`SELECT "linkId", "sentByUserId" AS "userId" FROM (
          SELECT "linkId", "sentByUserId",
                 ROW_NUMBER() OVER (
                   PARTITION BY "linkId" ORDER BY "createdAt" DESC
                 ) AS rn
          FROM "LinkInvitationCampaign"
          WHERE "linkId" IN (${sql.join(
            linkIds.map((id) => sql`${id}`),
            sql`, `,
          )})
        ) t WHERE rn <= 10`,
      );
      return res.rows as Array<{ linkId: string; userId: string }>;
    })(),
  ]);

  const candidateUserIds = [
    ...new Set([
      ...adminsRows.map((r) => r.userId),
      ...ownerRows.flatMap((l) => [
        l.document_documentId?.ownerId,
        l.dataRoom?.ownerId,
      ]),
      ...senderRows.map((s) => s.userId),
    ]),
  ].filter((id): id is string => !!id);
  const memberRows =
    candidateUserIds.length > 0
      ? await tx
          .select({
            organizationId: Member.organizationId,
            userId: Member.userId,
          })
          .from(Member)
          .where(
            and(
              inArray(Member.organizationId, orgIds),
              inArray(Member.userId, candidateUserIds),
            ),
          )
      : [];

  const adminsByOrg = new Map<string, string[]>();
  for (const r of adminsRows) {
    const list = adminsByOrg.get(r.organizationId) ?? [];
    list.push(r.userId);
    adminsByOrg.set(r.organizationId, list);
  }
  const membersByOrg = new Map<string, string[]>();
  for (const r of memberRows) {
    const list = membersByOrg.get(r.organizationId) ?? [];
    list.push(r.userId);
    membersByOrg.set(r.organizationId, list);
  }
  const ownersByLink = new Map<
    string,
    {
      documentOwnerId?: string | null | undefined;
      dataRoomOwnerId?: string | null | undefined;
    }
  >();
  for (const l of ownerRows) {
    ownersByLink.set(`${l.organizationId}:${l.id}`, {
      documentOwnerId: l.document_documentId?.ownerId,
      dataRoomOwnerId: l.dataRoom?.ownerId,
    });
  }
  const sendersByLink = new Map<string, string[]>();
  for (const s of senderRows) {
    const list = sendersByLink.get(s.linkId) ?? [];
    if (list.length < 10) list.push(s.userId);
    sendersByLink.set(s.linkId, list);
  }

  for (const { linkId, organizationId } of links) {
    const owners = ownersByLink.get(`${organizationId}:${linkId}`);
    const candidates = [
      owners?.documentOwnerId,
      owners?.dataRoomOwnerId,
      ...(sendersByLink.get(linkId) ?? []),
      ...(adminsByOrg.get(organizationId) ?? []),
    ].filter((id): id is string => !!id);
    const members = [...new Set(membersByOrg.get(organizationId) ?? [])];
    const memberSet = new Set(members);
    out.set(linkId, [...new Set(candidates.filter((id) => memberSet.has(id)))]);
  }

  return out;
}

/** One audience resolution for both channels: raw ids feed the in-app
 * notification (which filters centrally), emails feed the mail send. */
export async function resolveLinkAudienceEmails(
  tx: DbOrTx,
  input: {
    organizationId: string;
    linkId: string;
    dataRoomId?: string | null | undefined;
    emailKind: NotificationKind;
    actorUserId?: string | null | undefined;
  },
): Promise<{ audienceUserIds: string[]; emails: string[] }> {
  const audienceUserIds = (await resolveLinkAudience(tx, input)).filter(
    (id) => id !== input.actorUserId,
  );
  // One shared visibility resolution for the whole email path, exactly as
  // the in-app notify path resolves it.
  const roomScope = await resolveRoomAudienceScope(tx, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    userIds: audienceUserIds,
  });
  const userIds = await allowedEmailRecipients(tx, {
    organizationId: input.organizationId,
    kind: input.emailKind,
    userIds: visibleRoomRecipientIds(audienceUserIds, roomScope),
  });
  if (userIds.length === 0) return { audienceUserIds, emails: [] };

  const rows = await tx
    .select({ email: User.email })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(
      and(
        eq(Member.organizationId, input.organizationId),
        inArray(Member.userId, userIds),
      ),
    );
  return {
    audienceUserIds,
    emails: rows
      .map((r) => r.email)
      .filter((e): e is string => typeof e === "string" && !!e.trim()),
  };
}

/** Emails for a link audience, honoring room exclusion and email prefs. */
export async function linkAudienceEmails(
  tx: DbOrTx,
  input: {
    organizationId: string;
    linkId: string;
    dataRoomId?: string | null | undefined;
    emailKind: NotificationKind;
    actorUserId?: string | null | undefined;
  },
): Promise<string[]> {
  return (await resolveLinkAudienceEmails(tx, input)).emails;
}
