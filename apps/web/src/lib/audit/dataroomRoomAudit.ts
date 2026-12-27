import "server-only";

import {
  baseRow,
  emitAdminAudit,
  roomTargets,
  type AdminCtx,
  type RoomSettings,
} from "./dataroomAuditShared";

export function auditRoomCreated(
  ctx: AdminCtx & { dataroom: { id: string; name: string } },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_CREATED",
    targets: roomTargets(ctx.dataroom),
  });
}

export function auditRoomRenamed(
  ctx: AdminCtx & {
    dataroom: { id: string; name: string };
    previousName: string;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_RENAMED",
    targets: roomTargets(ctx.dataroom),
    metadata: {
      previousName: ctx.previousName,
    },
  });
}

export function roomSettingsDiff(
  previous: RoomSettings,
  updated: RoomSettings,
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  if (previous.enableQA !== updated.enableQA) {
    changes["enableQA"] = Boolean(updated.enableQA);
  }
  if (previous.purposeType !== updated.purposeType) {
    changes["purposeType"] = updated.purposeType;
    changes["previousPurposeType"] = previous.purposeType;
  }
  if (previous.customPurpose !== updated.customPurpose) {
    changes["customPurpose"] = updated.customPurpose;
    changes["previousCustomPurpose"] = previous.customPurpose;
  }
  if (previous.description !== updated.description) {
    changes["description"] = updated.description;
  }
  if (previous.roomOnlyUploads !== updated.roomOnlyUploads) {
    changes["roomOnlyUploads"] = Boolean(updated.roomOnlyUploads);
  }
  return changes;
}

export function auditRoomUpdated(
  ctx: AdminCtx & {
    dataroom: { id: string; name: string };
    changes: Record<string, unknown>;
    previousName?: string | undefined;
  },
): void {
  // A combined rename+settings save emits this single row (previousName
  // in metadata) instead of RENAMED + UPDATED for one mutation.
  const hasChanges = Object.keys(ctx.changes).length > 0;
  if (!hasChanges && !ctx.previousName) return;
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_UPDATED",
    targets: roomTargets(ctx.dataroom),
    metadata: {
      changes: ctx.changes,
      ...(ctx.previousName ? { previousName: ctx.previousName } : {}),
    },
  });
}

export function auditRoomArchived(
  ctx: AdminCtx & { dataroom: { id: string; name: string } },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_ARCHIVED",
    targets: roomTargets(ctx.dataroom),
  });
}

export function auditRoomUnarchived(
  ctx: AdminCtx & { dataroom: { id: string; name: string } },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_UNARCHIVED",
    targets: roomTargets(ctx.dataroom),
  });
}

export function auditRoomDeleted(
  ctx: AdminCtx & {
    dataroom: { id: string; name: string };
    metadata?: Record<string, unknown> | undefined;
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_DELETED",
    targets: roomTargets(ctx.dataroom),
    ...(ctx.metadata ? { metadata: ctx.metadata } : {}),
  });
}

export function auditRoomFromTemplate(
  ctx: AdminCtx & {
    dataroom: { id: string; name: string };
    source: { id: string; name: string };
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_CREATED_FROM_TEMPLATE",
    targets: roomTargets(ctx.dataroom),
    metadata: {
      sourceDataRoomId: ctx.source.id,
      sourceDataRoomName: ctx.source.name,
    },
  });
}

export function auditMemberAccess(
  ctx: AdminCtx & {
    targetUser: { id: string; name: string | null; email: string };
    change: "exclude" | "restore";
  },
): void {
  void emitAdminAudit({
    ...baseRow(ctx),
    action: "DATAROOM_MEMBER_ACCESS_CHANGED",
    targets: [
      {
        type: "user",
        id: ctx.targetUser.id,
        metadata: {
          name: ctx.targetUser.name || ctx.targetUser.email,
        },
      },
    ],
    metadata: { change: ctx.change },
  });
}
