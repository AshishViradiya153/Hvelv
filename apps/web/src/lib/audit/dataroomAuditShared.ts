import "server-only";

import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { toAuditActor, type AuditActorSource } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type {
  AuditLogTarget,
  RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";

const ADMIN_AUDIT_LABEL = "Dataroom admin";

export type AdminCtx = {
  organizationId: string;
  dataRoomId: string;
  user: AuditActorSource;
  req?: Request | undefined;
  /** Stable operation id (minted once per operation); makes event ids retry-safe. */
  operationId?: string | undefined;
};

export function baseRow(
  ctx: AdminCtx,
): Pick<
  RecordAuditLogOptions,
  "organizationId" | "dataroomId" | "actor" | "req" | "operationId"
> {
  return {
    organizationId: ctx.organizationId,
    dataroomId: ctx.dataRoomId,
    actor: toAuditActor(ctx.user),
    req: ctx.req,
    operationId: ctx.operationId,
  };
}

export function roomTargets(room: {
  id: string;
  name: string;
}): AuditLogTarget[] {
  return [
    {
      type: "dataroom",
      id: room.id,
      metadata: { name: room.name },
    },
  ];
}

export function emitAdminAudit(
  rows: RecordAuditLogOptions | RecordAuditLogOptions[],
): Promise<void> {
  return emitAudit(rows, ADMIN_AUDIT_LABEL);
}

export function emitNamedBulk(
  ctx: AdminCtx,
  items: Array<{ id: string; name: string }>,
  action: AuditAction,
  targetType: "document" | "dataroomFolder" | "dataroomSection",
): void {
  if (items.length === 0) return;

  void emitAdminAudit(
    items.map((item) => ({
      ...baseRow(ctx),
      action,
      targets: [
        {
          type: targetType,
          id: item.id,
          metadata: { name: item.name },
        },
      ],
    })),
  );
}

export function emitBulk<T>(
  ctx: AdminCtx,
  items: T[],
  build: (
    item: T,
  ) => Pick<RecordAuditLogOptions, "action" | "targets" | "metadata">,
): void {
  if (items.length === 0) return;

  void emitAdminAudit(
    items.map((item) => ({ ...baseRow(ctx), ...build(item) })),
  );
}

export type RoomSettings = {
  enableQA: boolean | null | undefined;
  purposeType: string | null | undefined;
  customPurpose: string | null | undefined;
  description: string | null | undefined;
  roomOnlyUploads: boolean | null | undefined;
};
