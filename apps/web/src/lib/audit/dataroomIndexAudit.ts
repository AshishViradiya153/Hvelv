import "server-only";

import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

export function auditIndexDownloaded(params: {
  organizationId: string;
  dataRoomId: string;
  actor: RecordAuditLogOptions["actor"];
  format: string;
  columns?: readonly string[] | undefined;
  viewId?: string | undefined;
  req?: Request | undefined;
}): void {
  const organizationId = params.organizationId.trim();
  const dataRoomId = params.dataRoomId.trim();
  if (!organizationId || !dataRoomId) {
    console.warn("[audit-skip] index download audit: missing org or room", {
      organizationId,
      dataRoomId,
    });
    return;
  }

  void emitAudit(
    {
      organizationId,
      dataroomId: dataRoomId,
      action: "DATAROOM_INDEX_DOWNLOADED",
      actor: params.actor,
      metadata: {
        format: params.format,
        ...(params.columns != null ? { columns: [...params.columns] } : {}),
        ...(params.viewId != null ? { viewId: params.viewId } : {}),
      },
      req: params.req,
    },
    "Dataroom index",
  );
}
