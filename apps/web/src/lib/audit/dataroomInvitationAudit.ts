import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { resolveAuditUser, userActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";

export const INVITATION_ACT = {
  created: "DATAROOM_INVITATION_CREATED",
  sent: "DATAROOM_INVITATION_SENT",
  sendFailed: "DATAROOM_INVITATION_SEND_FAILED",
  revoked: "DATAROOM_INVITATION_REVOKED",
  deleted: "DATAROOM_INVITATION_DELETED",
} as const satisfies Record<string, AuditAction>;

type InvitationAuditAction =
  (typeof INVITATION_ACT)[keyof typeof INVITATION_ACT];

/** Product audit row for an invitation lifecycle event (console seam stays for ops logs). */
export function auditInvitation(params: {
  organizationId: string;
  linkId: string;
  campaignId?: string | undefined;
  actorUserId?: string | undefined;
  action: InvitationAuditAction;
  metadata?: Record<string, unknown> | undefined;
}): void {
  // waitUntil: a bare floating promise is frozen with the response on
  // serverless, silently dropping the audit row.
  waitUntil(
    (async () => {
      const link = await db.query.Link.findFirst({
        columns: { dataRoomId: true },
        where: { id: params.linkId, organizationId: params.organizationId },
      }).catch(() => undefined);
      const actor = params.actorUserId
        ? userActor(await resolveAuditUser(params.actorUserId))
        : { id: "system", type: "SYSTEM" as const };
      await emitAudit(
        {
          organizationId: params.organizationId,
          dataroomId: link?.dataRoomId ?? "",
          linkId: params.linkId,
          action: params.action,
          actor,
          targets: [{ type: "link", id: params.linkId }],
          metadata: {
            ...(params.campaignId ? { campaignId: params.campaignId } : {}),
            ...params.metadata,
          },
        },
        "Link invitations",
      );
    })(),
  );
}
