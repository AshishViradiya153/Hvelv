import "server-only";

import type {
  AuditAction,
  AuditTargetType,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { type AuditUser } from "@/lib/audit/auditActor";
import type { AuditLogTarget } from "@/lib/tinybird/recordAuditLog";

import {
  baseRow,
  emitAdminAudit,
  emitBulk,
  emitNamedBulk,
  type AdminCtx,
} from "./dataroomAuditShared";

export function auditFoldersCreated(
  ctx: AdminCtx & {
    folders: Array<{
      id: string;
      name: string;
      parentFolderName: string | null;
    }>;
  },
): void {
  emitBulk(ctx, ctx.folders, (folder) => ({
    action: "DATAROOM_FOLDER_CREATED",
    targets: [
      {
        type: "dataroomFolder",
        id: folder.id,
        metadata: { name: folder.name },
      },
    ],
    metadata: {
      parentFolderName: folder.parentFolderName,
    },
  }));
}

export function auditFolderRenamed(
  ctx: AdminCtx & {
    folder: { id: string; name: string };
    previousName: string;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_FOLDER_RENAMED",
    targets: [
      {
        type: "dataroomFolder",
        id: ctx.folder.id,
        metadata: { name: ctx.folder.name },
      },
    ],
    metadata: {
      previousName: ctx.previousName,
    },
  });
}

export function auditFoldersMoved(
  ctx: AdminCtx & {
    folders: Array<{
      id: string;
      name: string;
      previousParentFolderName: string | null;
      targetParentFolderName: string | null;
    }>;
  },
): void {
  emitBulk(ctx, ctx.folders, (folder) => ({
    action: "DATAROOM_FOLDER_MOVED",
    targets: [
      {
        type: "dataroomFolder",
        id: folder.id,
        metadata: { name: folder.name },
      },
    ],
    metadata: {
      previousParentFolderName: folder.previousParentFolderName,
      targetParentFolderName: folder.targetParentFolderName,
    },
  }));
}

export function auditFoldersTrashed(
  ctx: AdminCtx & {
    folders: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(ctx, ctx.folders, "DATAROOM_FOLDER_TRASHED", "dataroomFolder");
}

export function auditFoldersRestored(
  ctx: AdminCtx & {
    folders: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(ctx, ctx.folders, "DATAROOM_FOLDER_RESTORED", "dataroomFolder");
}

export function auditFoldersPurged(
  ctx: AdminCtx & {
    folders: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(
    ctx,
    ctx.folders,
    "DATAROOM_FOLDER_PERMANENTLY_DELETED",
    "dataroomFolder",
  );
}

export function auditSectionsCreated(
  ctx: AdminCtx & {
    sections: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(
    ctx,
    ctx.sections,
    "DATAROOM_SECTION_CREATED",
    "dataroomSection",
  );
}

export function auditSectionRenamed(
  ctx: AdminCtx & {
    section: { id: string; name: string };
    previousName: string;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_SECTION_RENAMED",
    targets: [
      {
        type: "dataroomSection",
        id: ctx.section.id,
        metadata: { name: ctx.section.name },
      },
    ],
    metadata: { previousName: ctx.previousName },
  });
}

export function auditSectionsMoved(
  ctx: AdminCtx & {
    sections: Array<{
      id: string;
      name: string;
      previousParentFolderName?: string | null | undefined;
      targetParentFolderName?: string | null | undefined;
    }>;
  },
): void {
  emitBulk(ctx, ctx.sections, (section) => ({
    action: "DATAROOM_SECTION_MOVED",
    targets: [
      {
        type: "dataroomSection",
        id: section.id,
        metadata: { name: section.name },
      },
    ],
    metadata: {
      previousParentFolderName: section.previousParentFolderName ?? null,
      targetParentFolderName: section.targetParentFolderName ?? null,
    },
  }));
}

export function auditSectionsTrashed(
  ctx: AdminCtx & { sections: Array<{ id: string; name: string }> },
): void {
  emitNamedBulk(
    ctx,
    ctx.sections,
    "DATAROOM_SECTION_TRASHED",
    "dataroomSection",
  );
}

export function auditSectionsRestored(
  ctx: AdminCtx & { sections: Array<{ id: string; name: string }> },
): void {
  emitNamedBulk(
    ctx,
    ctx.sections,
    "DATAROOM_SECTION_RESTORED",
    "dataroomSection",
  );
}

export function auditSectionsPurged(
  ctx: AdminCtx & { sections: Array<{ id: string; name: string }> },
): void {
  emitNamedBulk(
    ctx,
    ctx.sections,
    "DATAROOM_SECTION_PERMANENTLY_DELETED",
    "dataroomSection",
  );
}

export function auditContentReordered(
  ctx: AdminCtx & {
    node: { id: string; name: string; nodeType: string };
    overNodeId: string;
  },
): void {
  const targetType =
    ctx.node.nodeType === "SECTION"
      ? "dataroomSection"
      : ctx.node.nodeType === "FOLDER"
        ? "dataroomFolder"
        : ctx.node.nodeType === "DOCUMENT"
          ? "document"
          : "dataroomFolder";
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_CONTENT_REORDERED",
    targets: [
      {
        type: targetType,
        id: ctx.node.id,
        metadata: { name: ctx.node.name, nodeType: ctx.node.nodeType },
      },
    ],
    metadata: { overNodeId: ctx.overNodeId },
  });
}

export function auditDocRenamed(
  ctx: AdminCtx & {
    document: { id: string; name: string };
    previousName: string;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DOCUMENT_RENAMED",
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      previousName: ctx.previousName,
    },
  });
}

/** Emits what looping `auditDocRenamed` would, in one call instead of N. */
export function auditDocRenamedBulk(
  params: AdminCtx & {
    document: { id: string; name: string };
    previousName: string;
    dataRoomIds: string[];
  },
): void {
  if (params.dataRoomIds.length === 0) return;
  const { dataRoomIds, ...ctx } = params;
  void emitAdminAudit(
    dataRoomIds.map((dataRoomId) => ({
      ...baseRow({ ...ctx, dataRoomId }),
      action: "DATAROOM_DOCUMENT_RENAMED" as const,
      targets: [
        {
          type: "document" as const,
          id: params.document.id,
          metadata: { name: params.document.name },
        },
      ],
      metadata: { previousName: params.previousName },
    })),
  );
}

export function auditDocsAdded(
  ctx: AdminCtx & {
    documents: Array<{
      id: string;
      name: string;
      folderName?: string | null | undefined;
    }>;
  },
): void {
  emitBulk(ctx, ctx.documents, (doc) => ({
    action: "DATAROOM_DOCUMENT_ADDED",
    targets: [
      {
        type: "document",
        id: doc.id,
        metadata: { name: doc.name },
      },
    ],
    metadata: {
      folderName: doc.folderName ?? null,
    },
  }));
}

export function auditDocsMoved(
  ctx: AdminCtx & {
    documents: Array<{
      id: string;
      name: string;
      previousFolderName: string | null;
      targetFolderName: string | null;
    }>;
  },
): void {
  emitBulk(ctx, ctx.documents, (doc) => ({
    action: "DATAROOM_DOCUMENT_MOVED",
    targets: [
      {
        type: "document",
        id: doc.id,
        metadata: { name: doc.name },
      },
    ],
    metadata: {
      previousFolderName: doc.previousFolderName,
      targetFolderName: doc.targetFolderName,
    },
  }));
}

export function auditDocsTrashed(
  ctx: AdminCtx & {
    documents: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(ctx, ctx.documents, "DATAROOM_DOCUMENT_TRASHED", "document");
}

export function auditDocsRestored(
  ctx: AdminCtx & {
    documents: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(ctx, ctx.documents, "DATAROOM_DOCUMENT_RESTORED", "document");
}

export function auditDocsPurged(
  ctx: AdminCtx & {
    documents: Array<{ id: string; name: string }>;
  },
): void {
  emitNamedBulk(
    ctx,
    ctx.documents,
    "DATAROOM_DOCUMENT_PERMANENTLY_DELETED",
    "document",
  );
}

export function auditVersionUploaded(
  ctx: AdminCtx & {
    document: { id: string; name: string };
    versionNumber: number;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DOCUMENT_VERSION_UPLOADED",
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      versionNumber: ctx.versionNumber,
    },
  });
}

export function auditVersionRenamed(
  ctx: AdminCtx & {
    document: { id: string; name: string };
    versionId: string;
    versionNumber?: number | undefined;
    previousName?: string | undefined;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DOCUMENT_VERSION_RENAMED",
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: {
      versionId: ctx.versionId,
      ...(ctx.versionNumber !== undefined
        ? { versionNumber: ctx.versionNumber }
        : {}),
      ...(ctx.previousName ? { previousName: ctx.previousName } : {}),
    },
  });
}

export function auditDocSettingsUpdated(
  ctx: AdminCtx & {
    document: { id: string; name: string };
    changes: Record<string, unknown>;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DOCUMENT_SETTINGS_UPDATED",
    targets: [
      {
        type: "document",
        id: ctx.document.id,
        metadata: { name: ctx.document.name },
      },
    ],
    metadata: { changes: ctx.changes },
  });
}

export function auditTransferred(
  ctx: Omit<AdminCtx, "dataRoomId"> & {
    sourceRoomId: string;
    targetRoomId: string;
    sourceRoomName: string;
    targetRoomName: string;
    items: Array<{
      id: string;
      destinationId?: string | undefined;
      name: string;
      type: "document" | "folder";
      mode: "copy" | "move";
      targetFolderName: string | null;
    }>;
  },
): void {
  if (ctx.items.length === 0) return;

  const build =
    (direction: "out" | "in", peerRoomId: string, peerRoomName: string) =>
    (item: (typeof ctx.items)[number]) => {
      const targetId =
        direction === "in" ? (item.destinationId ?? item.id) : item.id;
      return {
        action: "DATAROOM_CONTENT_TRANSFERRED" as const,
        targets: [
          {
            type: (item.type === "folder"
              ? "dataroomFolder"
              : "document") as AuditTargetType,
            id: targetId,
            metadata: { name: item.name },
          },
        ],
        metadata: {
          direction,
          mode: item.mode,
          peerDataRoomId: peerRoomId,
          peerDataRoomName: peerRoomName,
          targetFolderName: item.targetFolderName,
          targetDataRoomName:
            direction === "out" ? ctx.targetRoomName : ctx.sourceRoomName,
        },
      };
    };

  emitBulk(
    { ...ctx, dataRoomId: ctx.sourceRoomId },
    ctx.items,
    build("out", ctx.targetRoomId, ctx.targetRoomName),
  );
  emitBulk(
    { ...ctx, dataRoomId: ctx.targetRoomId },
    ctx.items,
    build("in", ctx.sourceRoomId, ctx.sourceRoomName),
  );
}

type PermMeta = {
  changeCount: number;
  documentCount: number;
  folderCount: number;
  reset?: boolean | undefined;
};

export const LINK_ACT = {
  created: "DATAROOM_LINK_CREATED",
  updated: "DATAROOM_LINK_UPDATED",
  archived: "DATAROOM_LINK_ARCHIVED",
  unarchived: "DATAROOM_LINK_UNARCHIVED",
  activated: "DATAROOM_LINK_ACTIVATED",
  deactivated: "DATAROOM_LINK_DEACTIVATED",
  permsUpdated: "DATAROOM_LINK_PERMISSIONS_UPDATED",
} as const satisfies Record<string, AuditAction>;

type LinkAct = (typeof LINK_ACT)[keyof typeof LINK_ACT];

type LinkRef = {
  id: string;
  name: string | null;
  dataRoomId: string | null;
  linkType: string;
};

function linkTargets(link: Pick<LinkRef, "id" | "name">): AuditLogTarget[] {
  return [
    {
      type: "link",
      id: link.id,
      ...(link.name ? { metadata: { name: link.name } } : {}),
    },
  ];
}

export function auditLink(
  organizationId: string,
  user: AuditUser,
  link: LinkRef,
  action: LinkAct,
): void {
  // Every link lifecycle is audited; links outside a room carry the empty
  // dataroomId (org-scoped row) instead of being silently skipped.
  void emitAdminAudit({
    ...baseRow({ organizationId, dataRoomId: link.dataRoomId ?? "", user }),
    action,
    targets: linkTargets(link),
  });
}

export function auditDocLinkRetarget(
  organizationId: string,
  user: AuditUser,
  link: { id: string; name: string | null },
  args: {
    roomIds: readonly string[];
    fromDocumentId: string | null;
    toDocumentId: string;
    fromDocumentName?: string | null | undefined;
    toDocumentName?: string | null | undefined;
    childCount?: number | undefined;
  },
): void {
  const roomIds = [
    ...new Set(args.roomIds.filter((id): id is string => Boolean(id))),
  ];
  const targetRoomIds = roomIds.length > 0 ? roomIds : [""];

  void emitAdminAudit(
    targetRoomIds.map((dataRoomId) => ({
      ...baseRow({ organizationId, dataRoomId, user }),
      action: "DATAROOM_DOCUMENT_LINK_RETARGETED" as const,
      linkId: link.id,
      targets: linkTargets(link),
      metadata: {
        previousDocumentId: args.fromDocumentId,
        documentId: args.toDocumentId,
        previousDocumentName: args.fromDocumentName ?? null,
        documentName: args.toDocumentName ?? null,
        ...(args.childCount != null ? { childCount: args.childCount } : {}),
      },
    })),
  );
}

export function auditLinkPerms(
  organizationId: string,
  user: AuditUser,
  link: { id: string; name: string | null; dataRoomId: string },
  meta: PermMeta,
): Promise<void> {
  if (meta.changeCount === 0 && !meta.reset) return Promise.resolve();

  return emitAdminAudit({
    ...baseRow({ organizationId, dataRoomId: link.dataRoomId, user }),
    action: LINK_ACT.permsUpdated,
    targets: linkTargets(link),
    metadata: {
      changeCount: meta.changeCount,
      documentCount: meta.documentCount,
      folderCount: meta.folderCount,
      ...(meta.reset ? { reset: true } : {}),
    },
  });
}

export const GROUP_ACT = {
  created: "DATAROOM_GROUP_CREATED",
  updated: "DATAROOM_GROUP_UPDATED",
  archived: "DATAROOM_GROUP_ARCHIVED",
  unarchived: "DATAROOM_GROUP_UNARCHIVED",
  membersUpdated: "DATAROOM_GROUP_MEMBERS_UPDATED",
  permsUpdated: "DATAROOM_GROUP_PERMISSIONS_UPDATED",
  deleted: "DATAROOM_GROUP_DELETED",
} as const satisfies Record<string, AuditAction>;

type GroupAct = (typeof GROUP_ACT)[keyof typeof GROUP_ACT];

type GroupRef = {
  id: string;
  name: string;
  dataRoomId: string | null;
};

function groupTargets(group: Pick<GroupRef, "id" | "name">): AuditLogTarget[] {
  return [
    {
      type: "group",
      id: group.id,
      ...(group.name ? { metadata: { name: group.name } } : {}),
    },
  ];
}

export function auditGroup(
  organizationId: string,
  user: AuditUser,
  group: GroupRef,
  action: GroupAct,
  metadata?: Record<string, unknown> | undefined,
): void {
  // Mirror auditLink: a group outside a room is an org-scoped row (empty
  // dataroomId), never a silently skipped lifecycle event.
  void emitAdminAudit({
    ...baseRow({ organizationId, dataRoomId: group.dataRoomId ?? "", user }),
    action,
    targets: groupTargets(group),
    ...(metadata ? { metadata } : {}),
  });
}

export function auditGroupPerms(
  organizationId: string,
  user: AuditUser,
  group: { id: string; name: string; dataRoomId: string },
  meta: PermMeta,
): void {
  if (meta.changeCount === 0 && !meta.reset) return;

  void emitAdminAudit({
    ...baseRow({ organizationId, dataRoomId: group.dataRoomId, user }),
    action: GROUP_ACT.permsUpdated,
    targets: groupTargets(group),
    metadata: {
      changeCount: meta.changeCount,
      documentCount: meta.documentCount,
      folderCount: meta.folderCount,
      ...(meta.reset ? { reset: true } : {}),
    },
  });
}
