import "server-only";

import { db } from "@hvelv/db";

import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

export type AuditUser = {
  id: string;
  name: string | null;
  email: string;
};

export type AuditActorSource = AuditUser;

export function userActor(user: AuditUser): RecordAuditLogOptions["actor"] {
  return {
    id: user.id,
    name: user.name || user.email,
    email: user.email,
    type: "USER",
  };
}

export function toAuditActor(
  actor: AuditActorSource,
): RecordAuditLogOptions["actor"] {
  return userActor(actor);
}

/** Resolve a user id to an audit actor; id-only fallback keeps email empty. */
export async function resolveAuditUser(userId: string): Promise<AuditUser> {
  try {
    const row = await db.query.User.findFirst({
      columns: { id: true, name: true, email: true },
      where: { id: userId },
    });
    if (row) return row;
  } catch {
    // Fall through: the id alone still attributes the row.
  }
  return { id: userId, name: userId, email: "" };
}

/** Viewer actor for audit rows; name falls back to email, then the anonymous label. */
export function viewerAuditActor(viewer: {
  id: string;
  email?: string | null | undefined;
  name?: string | null | undefined;
}): RecordAuditLogOptions["actor"] {
  const email = viewer.email?.trim() || undefined;
  return {
    id: viewer.id,
    type: "VIEWER",
    name: viewer.name?.trim() || email || ANONYMOUS_VIEWER_LABEL,
    email,
  };
}

/** API-key actor for audit rows; the key id is the visible name. */
export function apiActor(
  context: ApiKeyContext,
): RecordAuditLogOptions["actor"] {
  return {
    id: context.userId,
    name: context.apiKeyId,
    type: "API",
  };
}
