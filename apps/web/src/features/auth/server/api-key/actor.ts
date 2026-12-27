import "server-only";

import type { MemberRole } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { ApiError } from "@/lib/api/errors";

/** Actor from either transport; `apiKeyId` is set only for Bearer actors. */
export interface ApiActor {
  organizationId: string;
  userId: string;
  role: MemberRole;
  scope: "ALL" | "SHARED";
  apiKeyId?: string | undefined;
  transport?: "session" | "bearer" | undefined;
  /** SQL-facing list (null = unrestricted), kept for consumers outside auth. */
  dataroomIds: string[] | null;
  linkIds: string[] | null;
  /** Precomputed scope sets; checks fall back to the raw lists when absent. */
  dataroomIdSet?: ReadonlySet<string> | null | undefined;
  linkIdSet?: ReadonlySet<string> | null | undefined;
}

/** Build the membership set once from a scope list; null stays unrestricted. */
export function toScopeIdSet<T extends string>(
  ids: readonly T[] | null,
): ReadonlySet<T> | null {
  return ids ? new Set(ids) : null;
}

export function actorFromApiKey(context: ApiKeyContext): ApiActor {
  return {
    organizationId: context.organizationId,
    userId: context.userId,
    role: context.role,
    scope: contentScopeForRole(context.role),
    apiKeyId: context.apiKeyId,
    transport: context.transport,
    dataroomIds: context.dataroomIds,
    linkIds: context.linkIds,
    dataroomIdSet: context.dataroomIdSet,
    linkIdSet: context.linkIdSet,
  };
}

function scopeMiss(message: string): never {
  throw new ApiError({ code: "not_found", message });
}

/** Narrow list queries for dataroom-/link-scoped keys. Out-of-scope → 404. */
export function assertListDataroomScope(
  actor: ApiActor,
  dataroomId: string | undefined,
  linkScopedMessage: string,
): void {
  if (actor.linkIds) {
    scopeMiss(linkScopedMessage);
  }
  if (actor.dataroomIds && !dataroomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Dataroom-scoped keys must pass ?dataroomId=",
    });
  }
  if (actor.dataroomIds && dataroomId) {
    assertDataroomAllowed(actor, dataroomId);
  }
}

/** Block collection ops for link-scoped keys. Out-of-scope → 404. */
export function assertNotLinkScoped(actor: ApiActor, message: string): void {
  if (actor.linkIds) {
    scopeMiss(message);
  }
}

/** Org-scoped operations reject both link- and dataroom-narrowed keys. */
export function assertOrgScoped(actor: ApiActor, message = "Not found"): void {
  if (actor.linkIds || actor.dataroomIds) {
    scopeMiss(message);
  }
}

/** Precomputed scope set, falling back to the raw list. */
function dataroomScope(actor: ApiActor): ReadonlySet<string> | null {
  if (!actor.dataroomIds) return null;
  return actor.dataroomIdSet ?? new Set(actor.dataroomIds);
}

function linkScope(actor: ApiActor): ReadonlySet<string> | null {
  if (!actor.linkIds) return null;
  return actor.linkIdSet ?? new Set(actor.linkIds);
}

export function dataroomAllowed(
  actor: ApiActor,
  dataroomId: string | null | undefined,
): boolean {
  const allowed = dataroomScope(actor);
  if (!allowed) return true;
  return Boolean(dataroomId && allowed.has(dataroomId));
}

export function linkAllowed(actor: ApiActor, linkId: string): boolean {
  const allowed = linkScope(actor);
  if (!allowed) return true;
  return allowed.has(linkId);
}

/** Off-allowlist room → generic 404 (same shape as missing resource, no oracle). */
export function assertDataroomAllowed(
  actor: ApiActor,
  dataroomId: string | null | undefined,
  message = "Not found",
): void {
  if (!dataroomAllowed(actor, dataroomId)) {
    scopeMiss(message);
  }
}
