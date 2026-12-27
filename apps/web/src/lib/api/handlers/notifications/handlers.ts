import {
  kindPreferenceWriteSchema,
  notificationBulkSchema,
  notificationIdsOnlySchema,
  notificationsQuerySchema,
} from "@/features/notifications/schemas/values";
import {
  getPreferencesPayload,
  setKindPreference,
} from "@/features/notifications/server/preferences";
import {
  countUnread,
  countUnseen,
  listNotifications,
} from "@/features/notifications/server/queries/list";
import {
  deleteAll,
  deleteNotifications,
  markAllRead,
  markAllSeen,
  markRead,
  markSeen,
  markUnread,
} from "@/features/notifications/server/queries/read";

import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { isAdmin } from "@/features/auth/shared/roles";
import { ApiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/utils";

type NotificationActorArgs = {
  organizationId: string;
  userId: string;
  allScopeOverride: boolean | undefined;
};

/** Bearer actor: the key's gateway-intersected scope is authoritative. */
function actorArgsFromApiKey(context: ApiKeyContext): NotificationActorArgs {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return {
    organizationId: context.organizationId,
    userId: actor.userId,
    allScopeOverride: isAdmin(actor.role),
  };
}

function badRequest(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof z.ZodError) {
    return new ApiError({
      code: "bad_request",
      message: error.issues[0]?.message ?? "Invalid request",
    });
  }
  return new ApiError({
    code: "internal_server_error",
    message: "Notification request failed",
  });
}

/** Parses a write body once; Zod errors surface as 422 with field details. */
async function writeBody<T extends z.ZodType>(
  request: NextRequest,
  schema: T,
): Promise<z.infer<T>> {
  return schema.parse(await readJsonBody(request));
}

function scopeOf(args: NotificationActorArgs) {
  return {
    organizationId: args.organizationId,
    userId: args.userId,
    // The key's gateway-intersected scope is authoritative for bulk writes
    // too, exactly as it is for the feed. Absent overrides resolve the role.
    ...(args.allScopeOverride !== undefined
      ? {
          reader: {
            allScope: args.allScopeOverride,
          },
        }
      : {}),
  };
}

async function listNotificationsCore(
  request: NextRequest,
  actorArgs: NotificationActorArgs,
) {
  const { searchParams } = request.nextUrl;
  const { organizationId, userId, allScopeOverride } = actorArgs;

  let query: z.infer<typeof notificationsQuerySchema>;
  try {
    query = notificationsQuerySchema.parse({
      createdAt: searchParams.get("cursorCreatedAt") ?? undefined,
      id: searchParams.get("cursorId") ?? undefined,
      sig: searchParams.get("cursorSig") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
      category: searchParams
        .getAll("category")
        .flatMap((value) => value.split(","))
        .filter(Boolean),
      unreadOnly: searchParams.get("unreadOnly") ?? undefined,
      since: searchParams.get("since") ?? undefined,
    });
  } catch (error) {
    // Query-shape failures (partial cursor, bad `since`) are client errors:
    // the same 400 the read path returns for a bad signature, never a 422.
    throw badRequest(error);
  }

  return listNotifications(db, {
    organizationId,
    userId,
    cursor:
      query.createdAt && query.id
        ? { createdAt: query.createdAt, id: query.id, sig: query.sig }
        : null,
    limit: query.limit,
    categories: query.category,
    unreadOnly: query.unreadOnly ?? undefined,
    since: query.since ? new Date(query.since) : undefined,
    allScopeOverride,
  });
}

export async function listNotificationsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json({
    data: await listNotificationsCore(request, actorArgsFromApiKey(context)),
  });
}

async function unreadCountCore(actorArgs: NotificationActorArgs) {
  const { organizationId, userId, allScopeOverride } = actorArgs;
  const [unread, unseen] = await Promise.all([
    countUnread(db, organizationId, userId, allScopeOverride),
    countUnseen(db, organizationId, userId, allScopeOverride),
  ]);
  return { unread, unseen };
}

export async function unreadNotificationsV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json({
    data: await unreadCountCore(actorArgsFromApiKey(context)),
  });
}

async function preferencesCore(args: NotificationActorArgs) {
  return getPreferencesPayload(db, args.organizationId, args.userId);
}

export async function preferencesHandlerV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json({
    data: await preferencesCore(actorArgsFromApiKey(context)),
  });
}

export async function updatePreferenceV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const input = await writeBody(request, kindPreferenceWriteSchema);
  const scope = scopeOf(actorArgsFromApiKey(context));
  await setKindPreference(db, { ...scope, ...input });
  return NextResponse.json({ data: { ok: true } });
}

export async function markReadV1(request: NextRequest, context: ApiKeyContext) {
  const input = await writeBody(request, notificationBulkSchema);
  const scope = scopeOf(actorArgsFromApiKey(context));
  const marked =
    "all" in input
      ? await markAllRead(db, {
          ...scope,
          categories: input.categories ?? null,
        })
      : await markRead(db, scope, input.ids);
  return NextResponse.json({ data: { marked } });
}

export async function markUnreadV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const input = await writeBody(request, notificationIdsOnlySchema);
  const marked = await markUnread(
    db,
    scopeOf(actorArgsFromApiKey(context)),
    input.ids,
  );
  return NextResponse.json({ data: { marked } });
}

export async function markSeenV1(request: NextRequest, context: ApiKeyContext) {
  const input = await writeBody(request, notificationBulkSchema);
  const scope = scopeOf(actorArgsFromApiKey(context));
  const seen =
    "all" in input
      ? await markAllSeen(db, {
          ...scope,
          categories: input.categories ?? null,
        })
      : await markSeen(db, scope, input.ids);
  return NextResponse.json({ data: { seen } });
}

export async function deleteNotificationsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const input = await writeBody(request, notificationBulkSchema);
  const scope = scopeOf(actorArgsFromApiKey(context));
  const deleted =
    "all" in input
      ? await deleteAll(db, { ...scope, categories: input.categories ?? null })
      : await deleteNotifications(db, scope, input.ids);
  return NextResponse.json({ data: { deleted } });
}
