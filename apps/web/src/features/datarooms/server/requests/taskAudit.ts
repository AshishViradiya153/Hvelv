import "server-only";

import { viewerAuditActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";

type ViewerActor = {
  viewerId: string;
  email: string;
  viewId?: string | null | undefined;
};

/** Audit-safe link target: origin + path only — query/fragment may carry tokens. */
function redactedLinkUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

function actor(viewerActor: ViewerActor) {
  return viewerAuditActor({
    id: viewerActor.viewerId,
    email: viewerActor.email,
  });
}

export function auditTaskLinkOpened(input: {
  organizationId: string;
  dataRoomId: string;
  linkId: string;
  boardItemId: string;
  title: string;
  linkName: string;
  linkUrl: string;
  viewer: ViewerActor;
  req: Request;
  operationId?: string | undefined;
}): void {
  void emitAudit(
    {
      organizationId: input.organizationId,
      dataroomId: input.dataRoomId,
      linkId: input.linkId,
      operationId: input.operationId,
      action: "DATAROOM_TASK_LINK_OPENED",
      actor: actor(input.viewer),
      targets: [
        {
          type: "boardItem",
          id: input.boardItemId,
          metadata: {
            title: input.title,
            linkName: input.linkName,
            ...(redactedLinkUrl(input.linkUrl)
              ? { linkUrl: redactedLinkUrl(input.linkUrl) }
              : {}),
          },
        },
      ],
      metadata: {
        viewId: input.viewer.viewId ?? null,
        checklistAction: "LINK",
      },
      req: input.req,
    },
    "Task link",
  );
}

export function auditTaskFileDownloaded(input: {
  organizationId: string;
  dataRoomId: string;
  linkId: string;
  boardItemId: string;
  title: string;
  documentId: string;
  /** The document's display name, as the room shows it. */
  documentName: string;
  viewer: ViewerActor;
  req: Request;
  operationId?: string | undefined;
}): void {
  void emitAudit(
    {
      organizationId: input.organizationId,
      dataroomId: input.dataRoomId,
      linkId: input.linkId,
      operationId: input.operationId,
      action: "DATAROOM_DOCUMENT_DOWNLOADED",
      actor: actor(input.viewer),
      targets: [
        {
          type: "document",
          id: input.documentId,
          metadata: { name: input.documentName },
        },
      ],
      metadata: {
        viewId: input.viewer.viewId ?? null,
        boardItemId: input.boardItemId,
        taskTitle: input.title,
        checklistAction: "FILE_DOWNLOAD",
        count: 1,
      },
      req: input.req,
    },
    "Task download",
  );
}
