import { viewerAuditActor } from "@/lib/audit/auditActor";

import "server-only";

import {
  roomSessionAuditAction,
  VIEWER_AUDIT_SOURCE,
  type AuditAction,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { foldersWithParents } from "@/features/datarooms/server/access/dataroomBulkHelpers";
import { emitAudit } from "@/lib/audit/emitAudit";
import type {
  AuditLogTarget,
  RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";
import { capitalize } from "@/lib/utils";
import { resolveRequestGeo } from "@/lib/utils/geo";
import { userAgentFromString } from "@/lib/utils/userAgent";

type Viewer = {
  id: string;
  email: string;
  name?: string | null | undefined;
};

type ViewerCtx = {
  organizationId: string;
  dataRoomId: string;
  linkId: string;
  viewer: Viewer;
  viewId?: string | null | undefined;
  source?:
    | typeof VIEWER_AUDIT_SOURCE.dataroomUpload
    | typeof VIEWER_AUDIT_SOURCE.collectUpload
    | undefined;
  req?: Request | undefined;
  /** Stable operation id for deterministic, retry-safe event ids. */
  operationId?: string | undefined;
};

function viewerActor(viewer: Viewer): RecordAuditLogOptions["actor"] {
  return viewerAuditActor(viewer);
}

function baseRow(
  ctx: ViewerCtx,
): Pick<
  RecordAuditLogOptions,
  "organizationId" | "dataroomId" | "actor" | "req" | "operationId"
> {
  return {
    organizationId: ctx.organizationId,
    dataroomId: ctx.dataRoomId,
    actor: viewerActor(ctx.viewer),
    req: ctx.req,
    operationId: ctx.operationId,
  };
}

function viewerMeta(ctx: ViewerCtx): Record<string, unknown> {
  return {
    viewId: ctx.viewId ?? null,
    ...(ctx.source ? { source: ctx.source } : {}),
  };
}

function emitViewerAudit(
  rows: RecordAuditLogOptions | RecordAuditLogOptions[],
): void {
  void emitAudit(rows, "Dataroom viewer");
}

type RoomViewedViewer = {
  id?: string | null | undefined;
  email?: string | null | undefined;
  name?: string | null | undefined;
};

export function auditDataroomViewed(params: {
  organizationId: string;
  dataRoomId: string;
  linkId: string;
  linkName?: string | null | undefined;
  groupId?: string | null | undefined;
  groupName?: string | null | undefined;
  viewId: string;
  viewer: RoomViewedViewer;
  isInternal?: boolean | undefined;
  source?: typeof VIEWER_AUDIT_SOURCE.collectRoomOpen | undefined;
  req: Request;
}): void {
  const headersList = params.req.headers;
  const geo = resolveRequestGeo(headersList);
  const ua = userAgentFromString(headersList.get("user-agent") || undefined);
  const email = params.viewer.email?.trim() || undefined;

  const targets: AuditLogTarget[] = [
    {
      type: "link",
      id: params.linkId,
      metadata: { name: params.linkName },
    },
  ];
  if (params.groupId && params.groupName) {
    targets.push({
      type: "group",
      id: params.groupId,
      metadata: { name: params.groupName },
    });
  }

  emitViewerAudit({
    organizationId: params.organizationId,
    dataroomId: params.dataRoomId,
    linkId: params.linkId,
    groupId: params.groupId ?? undefined,
    action: roomSessionAuditAction(params.source) satisfies AuditAction,
    actor: {
      id: params.viewer.id || "anonymous",
      name: params.viewer.name?.trim() || email || ANONYMOUS_VIEWER_LABEL,
      email,
      type: "VIEWER",
    },
    targets,
    metadata: {
      viewId: params.viewId,
      isInternal: params.isInternal ?? false,
      device: (ua.device.type && capitalize(ua.device.type)) || "Desktop",
      browser: ua.browser.name || "Unknown",
      os: ua.os.name || "Unknown",
      country: geo.country,
      city: geo.city,
      ...(params.source ? { source: params.source } : {}),
    },
    req: params.req,
  });
}

export function auditViewerDocsUploaded(
  ctx: ViewerCtx & {
    documents: Array<{
      id: string;
      name: string;
      folderName?: string | null | undefined;
      contentType?: string | null | undefined;
      fileSize?: number | null | undefined;
    }>;
  },
): void {
  if (ctx.documents.length === 0) return;

  emitViewerAudit(
    ctx.documents.map((doc) => ({
      ...baseRow(ctx),
      action: "DATAROOM_VIEWER_DOCUMENT_UPLOADED" satisfies AuditAction,
      targets: [
        {
          type: "document",
          id: doc.id,
          metadata: {
            name: doc.name,
            ...(doc.contentType ? { contentType: doc.contentType } : {}),
          },
        },
      ],
      metadata: {
        ...viewerMeta(ctx),
        folderName: doc.folderName ?? null,
      },
    })),
  );
}

export function auditViewerDocReplaced(
  ctx: ViewerCtx & {
    document: { id: string; name: string };
    previousName?: string | undefined;
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_VIEWER_DOCUMENT_REPLACED" satisfies AuditAction,
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
      ...(ctx.previousName && ctx.previousName !== ctx.document.name
        ? { previousName: ctx.previousName }
        : {}),
    },
  });
}

export function auditViewerDocVersionAdded(
  ctx: ViewerCtx & {
    document: { id: string; name: string };
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_VIEWER_DOCUMENT_VERSION_ADDED" satisfies AuditAction,
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
    },
  });
}

export function auditViewerDocDeleted(
  ctx: ViewerCtx & {
    document: { id: string; name: string };
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_VIEWER_DOCUMENT_DELETED" satisfies AuditAction,
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
    },
  });
}

export function auditViewerDocRenamed(
  ctx: ViewerCtx & {
    document: { id: string; name: string };
    previousName: string;
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_VIEWER_DOCUMENT_RENAMED" satisfies AuditAction,
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
      previousName: ctx.previousName,
    },
  });
}

export async function auditViewerFoldersCreated(
  ctx: ViewerCtx & {
    folders: Array<{
      id: string;
      name: string;
      parentId: string | null;
    }>;
  },
): Promise<void> {
  if (ctx.folders.length === 0) return;

  const folders = await foldersWithParents(
    ctx.dataRoomId,
    ctx.organizationId,
    ctx.folders,
  );

  emitViewerAudit(
    folders.map((folder) => ({
      ...baseRow(ctx),
      action: "DATAROOM_FOLDER_CREATED" satisfies AuditAction,
      targets: [
        {
          type: "dataroomFolder",
          id: folder.id,
          metadata: { name: folder.name },
        },
      ],
      metadata: {
        ...viewerMeta(ctx),
        parentFolderName: folder.parentFolderName,
      },
    })),
  );
}

export function auditViewerFolderRenamed(
  ctx: ViewerCtx & {
    folder: { id: string; name: string };
    previousName?: string | undefined;
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_FOLDER_RENAMED" satisfies AuditAction,
    targets: [
      {
        type: "dataroomFolder",
        id: ctx.folder.id,
        metadata: { name: ctx.folder.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
      ...(ctx.previousName && ctx.previousName !== ctx.folder.name
        ? { previousName: ctx.previousName }
        : {}),
    },
  });
}

export function auditViewerFolderTrashed(
  ctx: ViewerCtx & { folder: { id: string; name: string } },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_FOLDER_TRASHED" satisfies AuditAction,
    targets: [
      {
        type: "dataroomFolder",
        id: ctx.folder.id,
        metadata: { name: ctx.folder.name },
      },
    ],
    metadata: { ...viewerMeta(ctx), linkId: ctx.linkId },
  });
}

export function auditViewerDocMoved(
  ctx: ViewerCtx & {
    document: { id: string; name: string };
    targetParentId?: string | null | undefined;
  },
): void {
  emitViewerAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DOCUMENT_MOVED" satisfies AuditAction,
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      ...viewerMeta(ctx),
      linkId: ctx.linkId,
      targetParentId: ctx.targetParentId ?? null,
    },
  });
}

/** Failed viewer access attempt (wrong password, bad OTP, blocked, unavailable link). */
export function auditAccessDenied(params: {
  organizationId: string;
  dataroomId?: string | null | undefined;
  linkId?: string | null | undefined;
  groupId?: string | null | undefined;
  actor: {
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
  reason: string;
  req?: Request | undefined;
}): void {
  const email = params.actor.email?.trim() || undefined;
  emitViewerAudit({
    organizationId: params.organizationId,
    dataroomId: params.dataroomId ?? "",
    linkId: params.linkId ?? undefined,
    groupId: params.groupId ?? undefined,
    action: "DATAROOM_ACCESS_DENIED",
    actor: {
      id: email || "anonymous",
      name: params.actor.name?.trim() || email || ANONYMOUS_VIEWER_LABEL,
      email,
      type: "VIEWER",
    },
    metadata: { reason: params.reason },
    req: params.req,
  });
}

export function auditAgreed(params: {
  organizationId: string;
  /** Empty string = org-scoped (standalone document-link acceptance). */
  roomId: string;
  linkId?: string | null | undefined;
  groupId?: string | null | undefined;
  isInternal?: boolean | undefined;
  viewId: string;
  actor: {
    id?: string | null | undefined;
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
  doc: { id: string; name?: string | null | undefined };
  req?: Request | undefined;
}): void {
  const email = params.actor.email?.trim() || undefined;
  const actorName =
    params.actor.name?.trim() || email || ANONYMOUS_VIEWER_LABEL;

  emitViewerAudit({
    organizationId: params.organizationId,
    dataroomId: params.roomId,
    linkId: params.linkId ?? undefined,
    groupId: params.groupId ?? undefined,
    action: "DATAROOM_AGREEMENT_ACCEPTED",
    actor: {
      id: params.actor.id || "anonymous",
      name: actorName,
      email,
      type: "VIEWER",
    },
    targets: [
      {
        type: "document",
        id: params.doc.id,
        ...(params.doc.name ? { metadata: { name: params.doc.name } } : {}),
      },
    ],
    metadata: {
      viewId: params.viewId,
      ...(params.isInternal === undefined
        ? {}
        : { isInternal: params.isInternal }),
    },
    req: params.req,
  });
}
