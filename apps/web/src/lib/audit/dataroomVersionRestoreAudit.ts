import "server-only";

import { userActor, type AuditActorSource } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

type RoomCtx = {
  organizationId: string;
  dataRoomId: string;
  document: { id: string; name: string };
  previousVersionNumber: number;
  targetVersionNumber: number;
  previousVersionId?: string | undefined;
  targetVersionId?: string | undefined;
  operationId?: string | null | undefined;
  req?: Request | undefined;
};

function emitRoomAudit({
  actor,
  label,
  extraMeta,
  ...ctx
}: RoomCtx & {
  actor: RecordAuditLogOptions["actor"];
  label: string;
  extraMeta?: Record<string, string> | undefined;
}): Promise<void> {
  return emitAudit(
    {
      organizationId: ctx.organizationId,
      dataroomId: ctx.dataRoomId,
      actor,
      req: ctx.req,
      operationId: ctx.operationId ?? undefined,
      action: "DATAROOM_DOCUMENT_VERSION_RESTORED",
      targets: [
        {
          type: "document",
          id: ctx.document.id,
          metadata: { name: ctx.document.name },
        },
      ],
      metadata: {
        previousVersionNumber: ctx.previousVersionNumber,
        versionNumber: ctx.targetVersionNumber,
        ...(ctx.previousVersionId
          ? { previousVersionId: ctx.previousVersionId }
          : {}),
        ...(ctx.targetVersionId
          ? { targetVersionId: ctx.targetVersionId }
          : {}),
        ...(ctx.operationId ? { operationId: ctx.operationId } : {}),
        ...extraMeta,
      },
    },
    label,
  );
}

export function auditVersionRestored(
  ctx: RoomCtx & { user: AuditActorSource },
): Promise<void> {
  return emitRoomAudit({
    ...ctx,
    actor: userActor(ctx.user),
    label: "Dataroom admin",
  });
}

/** API-key variant of the per-room restore audit row. */
export function auditVersionRestoredApi(
  ctx: RoomCtx & {
    actor: RecordAuditLogOptions["actor"];
    apiKeyId: string | undefined;
  },
): Promise<void> {
  return emitRoomAudit({
    ...ctx,
    label: "api-version-restore-room",
    extraMeta: ctx.apiKeyId ? { apiKeyId: ctx.apiKeyId } : {},
  });
}
