import "server-only";

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";

import { and, db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { ApiKey, ApiKeyAudit, Member, User } from "@hvelv/db/schema";
import { dayKey } from "@hvelv/shared/lib/format";

import {
  evictApiKeyActorCache,
  evictApiKeyActorCacheAfterCommit,
} from "@/features/auth/server/api-key/actorCache";
import { hashSecret, mintSecret } from "@/features/auth/server/api-key/keys";
import { isFreshSession } from "@/features/auth/server/session/gateway";
import {
  createApiKeySchema,
  updateApiKeySchema,
  type CreateApiKey,
  type UpdateApiKey,
} from "@/features/auth/shared/api-key/schemas.ts";
import { isAdmin } from "@/features/auth/shared/roles";
import { assertFeatureAllowed } from "@/features/billing/server";
import { encodeBody, plainBodyText } from "@/features/notifications";
import {
  emit,
  notifySecurityAlert,
  resolveAdminIds,
} from "@/features/notifications/server";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { transferOwnedContentTx } from "@/lib/api/session/contentTransfer.service";
import { readJsonBody } from "@/lib/api/utils";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { devKeysUrl } from "@/lib/utils/routes/settingsRoutes";

import { toApiKey } from "./serialize";

export {
  listKeys,
  listKeysQuerySchema,
} from "@/features/auth/server/api-key/listKeys";

function toStoredList(
  ids: readonly string[] | null | undefined,
): string[] | null | undefined {
  if (ids === undefined) return undefined;
  if (ids === null) return null;
  return [...new Set(ids)];
}

function machineUserName(keyName: string): string {
  return `API Key: ${keyName}`;
}

/** The identity an org key acts as: a User that is never a member and cannot sign in. */
async function createMachineUser(
  tx: DbOrTx,
  organizationId: string,
  keyName: string,
): Promise<string> {
  const [user] = await tx
    .insert(User)
    .values({
      name: machineUserName(keyName),
      email: `apikey-${randomUUID()}@machine.hvelv.invalid`,
      emailVerified: true,
      machineOrganizationId: organizationId,
    })
    .returning({ id: User.id });
  if (!user) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to create machine identity for API key",
    });
  }
  return user.id;
}

async function assertScopeIdsOwned(
  organizationId: string,
  dataroomIds: readonly string[] | null,
  linkIds: readonly string[] | null,
): Promise<void> {
  if (dataroomIds?.length) {
    const { dataRoom } = await import("@hvelv/db/schema");
    const uniqueIds = [...new Set(dataroomIds)];
    const rows = await db
      .select({ id: dataRoom.id })
      .from(dataRoom)
      .where(
        and(
          eq(dataRoom.organizationId, organizationId),
          inArray(dataRoom.id, uniqueIds),
        ),
      );
    if (rows.length !== uniqueIds.length) {
      throw new ApiError({
        code: "not_found",
        message: "One or more dataroomIds were not found in this organization",
      });
    }
  }
  if (linkIds?.length) {
    const { Link } = await import("@hvelv/db/schema");
    const uniqueIds = [...new Set(linkIds)];
    const rows = await db
      .select({ id: Link.id })
      .from(Link)
      .where(
        and(
          eq(Link.organizationId, organizationId),
          inArray(Link.id, uniqueIds),
        ),
      );
    if (rows.length !== uniqueIds.length) {
      throw new ApiError({
        code: "not_found",
        message: "One or more linkIds were not found in this organization",
      });
    }
  }
}

/** Membership removal deletes personal keys. */
export async function deleteMemberKeys(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<number> {
  const deleted = await tx
    .delete(ApiKey)
    .where(
      and(
        eq(ApiKey.organizationId, organizationId),
        eq(ApiKey.owner, "personal"),
        eq(ApiKey.actorUserId, userId),
      ),
    )
    .returning({ id: ApiKey.id });
  if (deleted.length > 0) {
    await tx.insert(ApiKeyAudit).values(
      deleted.map((key) => ({
        organizationId,
        apiKeyId: key.id,
        action: "deleted_on_member_remove",
        endpoint: "members:remove",
      })),
    );
    for (const key of deleted) evictApiKeyActorCacheAfterCommit(key.id);
  }
  return deleted.length;
}

/** Personal keys need no rewrite on demotion: the gateway intersects key role with the
 * creator's live role per request. This only audits impact. */
export async function downgradeMemberKeys(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
  endpoint = "members:update-role",
): Promise<number> {
  const affected = await tx
    .select({ id: ApiKey.id })
    .from(ApiKey)
    .where(
      and(
        eq(ApiKey.organizationId, organizationId),
        eq(ApiKey.owner, "personal"),
        eq(ApiKey.actorUserId, userId),
      ),
    );
  if (affected.length === 0) return 0;
  await tx.insert(ApiKeyAudit).values(
    affected.map((key) => ({
      organizationId,
      apiKeyId: key.id,
      action: "permissions_reduced_on_member_demote",
      endpoint,
    })),
  );
  for (const key of affected) evictApiKeyActorCacheAfterCommit(key.id);
  return affected.length;
}

/** Org keys outlive their creator by design; tell admins so they can review them. */
export async function alertOrgKeysOfMember(
  organizationId: string,
  userId: string,
  change: "removed" | "demoted",
): Promise<void> {
  const keys = await db
    .select({ name: ApiKey.name })
    .from(ApiKey)
    .where(
      and(
        eq(ApiKey.organizationId, organizationId),
        eq(ApiKey.owner, "organization"),
        eq(ApiKey.createdByUserId, userId),
      ),
    );
  if (keys.length === 0) return;
  const [organization, recipients] = await Promise.all([
    db.query.Organization.findFirst({
      columns: { slug: true },
      where: { id: organizationId },
    }),
    resolveAdminIds(db, organizationId),
  ]);
  const names = keys.map((key) => key.name).join(", ");
  await emit("security:apikey", () =>
    notifySecurityAlert({
      organizationId,
      userIds: recipients,
      body: encodeBody(
        change === "removed" ? "apiKeyMemberRemoved" : "apiKeyMemberDemoted",
        { names: plainBodyText(names) },
      ),
      deepLink: devKeysUrl(organization?.slug ?? ""),
      dedupeKey: `security:apikey-member-${change}:${organizationId}:${userId}:${dayKey()}`,
    }),
  );
}

/** Resolve the fresh actor's role under the assignment lock. */
async function freshMemberRole(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<"owner" | "admin" | "member" | null> {
  const [member] = await tx
    .select({ role: Member.role })
    .from(Member)
    .where(
      and(eq(Member.organizationId, organizationId), eq(Member.userId, userId)),
    )
    .limit(1);
  return (member?.role as "owner" | "admin" | "member" | null) ?? null;
}

async function resolveAdminIdsForKeys(
  organizationId: string,
): Promise<string[]> {
  return resolveAdminIds(db, organizationId);
}

export async function createKey(
  request: NextRequest,
  context: OrganizationContext,
) {
  // Minting a (potentially permanent, 2FA-free) credential is a step-up action.
  if (!context.sessionCreatedAt || !isFreshSession(context.sessionCreatedAt)) {
    throw new ApiError({
      code: "forbidden",
      message: "Sign in again to create an API key",
    });
  }
  const input: CreateApiKey = createApiKeySchema(
    await serverMsgTranslator(),
  ).parse(await readJsonBody(request));
  await assertFeatureAllowed(
    context.organizationId,
    "apiKeys",
    "API keys require the Business+ plan. Upgrade to create API keys.",
  );
  const dataroomIds = toStoredList(input.dataroomIds) ?? null;
  const linkIds = toStoredList(input.linkIds) ?? null;
  const ipAllowlist = toStoredList(input.ipAllowlist) ?? null;
  await assertScopeIdsOwned(context.organizationId, dataroomIds, linkIds);
  const { secret, prefix } = mintSecret();

  const row = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `assign-role:${context.organizationId}`);
    const role = await freshMemberRole(
      tx,
      context.organizationId,
      context.userId,
    );
    if (!role) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to create API keys",
      });
    }
    // Organization keys act as ADMIN and outlive the creator: only admins may mint them.
    if (input.owner === "organization" && !isAdmin(role)) {
      throw new ApiError({
        code: "forbidden",
        message: "Only administrators can create organization API keys",
      });
    }
    const actorUserId =
      input.owner === "organization"
        ? await createMachineUser(tx, context.organizationId, input.name)
        : context.userId;
    const [inserted] = await tx
      .insert(ApiKey)
      .values({
        owner: input.owner,
        actorUserId,
        organizationId: context.organizationId,
        name: input.name,
        keyPrefix: prefix,
        keyHash: hashSecret(secret),
        dataroomIds,
        linkIds,
        createdByUserId: context.userId,
        expiresAt: input.expiresInDays
          ? new Date(Date.now() + input.expiresInDays * 86400_000)
          : null,
        ipAllowlist,
      })
      .returning();
    if (!inserted) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create API key",
      });
    }
    await tx.insert(ApiKeyAudit).values({
      organizationId: context.organizationId,
      apiKeyId: inserted.id,
      actorUserId: context.userId,
      action: "created",
      endpoint: request.nextUrl.pathname,
    });
    return inserted;
  });
  const alertRecipients = await resolveAdminIdsForKeys(context.organizationId);
  waitUntil(
    emit("security:apikey", () =>
      notifySecurityAlert({
        organizationId: context.organizationId,
        userIds: alertRecipients,
        body: encodeBody("apiKeyCreated", {
          name: plainBodyText(input.name),
        }),
        deepLink: devKeysUrl(context.organization.slug),
        dedupeKey: `security:apikey:${row.id}`,
      }),
    ),
  );
  return NextResponse.json(
    {
      data: {
        ...toApiKey(row),
        secret,
      },
    },
    {
      status: 201,
      headers: { Location: `/api/v1/api-keys/${row.id}` },
    },
  );
}

export async function getKey(
  _request: NextRequest,
  context: OrganizationContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const row = await db.query.ApiKey.findFirst({
    where: { id, organizationId: context.organizationId },
  });
  if (!row) {
    throw new ApiError({ code: "not_found", message: "API key not found" });
  }
  return NextResponse.json({ data: toApiKey(row) });
}

export async function patchKey(
  request: NextRequest,
  context: OrganizationContext,
  params: RouteParams,
) {
  if (!context.sessionCreatedAt || !isFreshSession(context.sessionCreatedAt)) {
    throw new ApiError({
      code: "forbidden",
      message: "Sign in again to modify an API key",
    });
  }
  const id = routeParam(params, "id");
  const input: UpdateApiKey = updateApiKeySchema(
    await serverMsgTranslator(),
  ).parse(await readJsonBody(request));
  const dataroomIds = toStoredList(input.dataroomIds);
  const linkIds = toStoredList(input.linkIds);
  const ipAllowlist = toStoredList(input.ipAllowlist);
  if (dataroomIds?.length || linkIds?.length) {
    await assertScopeIdsOwned(
      context.organizationId,
      dataroomIds ?? null,
      linkIds ?? null,
    );
  }
  const scopePatch =
    dataroomIds !== undefined && dataroomIds !== null && dataroomIds.length > 0
      ? { dataroomIds, linkIds: null }
      : linkIds !== undefined && linkIds !== null && linkIds.length > 0
        ? { linkIds, dataroomIds: null }
        : {
            ...(dataroomIds !== undefined ? { dataroomIds: null } : {}),
            ...(linkIds !== undefined ? { linkIds: null } : {}),
          };
  const where = and(
    eq(ApiKey.id, id),
    eq(ApiKey.organizationId, context.organizationId),
  );
  const result = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `assign-role:${context.organizationId}`);
    const role = await freshMemberRole(
      tx,
      context.organizationId,
      context.userId,
    );
    if (!role) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to manage this API key",
      });
    }
    const [before] = await tx.select().from(ApiKey).where(where).for("update");
    if (!before) return null;
    // Personal keys belong to their creator; admins can manage any key.
    if (
      !isAdmin(role) &&
      !(
        before.owner === "personal" && before.createdByUserId === context.userId
      )
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to manage this API key",
      });
    }
    const [after] = await tx
      .update(ApiKey)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
          : {}),
        ...scopePatch,
        ...(ipAllowlist !== undefined ? { ipAllowlist } : {}),
        updatedAt: new Date(),
      })
      .where(where)
      .returning();
    if (!after) return null;
    if (input.name !== undefined && after.owner === "organization") {
      await tx
        .update(User)
        .set({ name: machineUserName(after.name) })
        .where(eq(User.id, after.actorUserId));
    }
    await tx.insert(ApiKeyAudit).values({
      organizationId: context.organizationId,
      apiKeyId: id,
      actorUserId: context.userId,
      action: "updated",
      endpoint: request.nextUrl.pathname,
    });
    return { row: after };
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "API key not found" });
  }
  await evictApiKeyActorCache(id);
  return NextResponse.json({ data: toApiKey(result.row) });
}

export async function deleteKey(
  request: NextRequest,
  context: OrganizationContext,
  params: RouteParams,
) {
  if (!context.sessionCreatedAt || !isFreshSession(context.sessionCreatedAt)) {
    throw new ApiError({
      code: "forbidden",
      message: "Sign in again to delete an API key",
    });
  }
  const id = routeParam(params, "id");
  const row = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `assign-role:${context.organizationId}`);
    const role = await freshMemberRole(
      tx,
      context.organizationId,
      context.userId,
    );
    if (!role) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to manage this API key",
      });
    }
    const [existing] = await tx
      .select({
        owner: ApiKey.owner,
        actorUserId: ApiKey.actorUserId,
        createdByUserId: ApiKey.createdByUserId,
      })
      .from(ApiKey)
      .where(
        and(
          eq(ApiKey.id, id),
          eq(ApiKey.organizationId, context.organizationId),
        ),
      )
      .for("update");
    if (!existing) return null;
    if (
      !isAdmin(role) &&
      !(
        existing.owner === "personal" &&
        existing.createdByUserId === context.userId
      )
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to manage this API key",
      });
    }
    const [deleted] = await tx
      .delete(ApiKey)
      .where(
        and(
          eq(ApiKey.id, id),
          eq(ApiKey.organizationId, context.organizationId),
        ),
      )
      .returning({ id: ApiKey.id, name: ApiKey.name });
    if (!deleted) return null;
    if (existing.owner === "organization") {
      // Transfer machine-owned content first: DataRoom.ownerId is ON DELETE RESTRICT.
      const [owner] = await tx
        .select({ userId: Member.userId })
        .from(Member)
        .where(
          and(
            eq(Member.organizationId, context.organizationId),
            eq(Member.role, "owner"),
          ),
        )
        .limit(1);
      if (owner && owner.userId !== existing.actorUserId) {
        await transferOwnedContentTx(tx, {
          organizationId: context.organizationId,
          fromUserId: existing.actorUserId,
          toUserId: owner.userId,
        });
      }
      await tx
        .delete(User)
        .where(
          and(
            eq(User.id, existing.actorUserId),
            eq(User.machineOrganizationId, context.organizationId),
          ),
        );
    }
    await tx.insert(ApiKeyAudit).values({
      organizationId: context.organizationId,
      apiKeyId: id,
      actorUserId: context.userId,
      action: "deleted",
      endpoint: request.nextUrl.pathname,
    });
    return deleted;
  });
  if (!row) {
    throw new ApiError({ code: "not_found", message: "API key not found" });
  }
  await evictApiKeyActorCache(id);
  const alertRecipients = await resolveAdminIdsForKeys(context.organizationId);
  waitUntil(
    emit("security:apikey", () =>
      notifySecurityAlert({
        organizationId: context.organizationId,
        userIds: alertRecipients,
        body: encodeBody("apiKeyRevoked", { name: plainBodyText(row.name) }),
        deepLink: devKeysUrl(context.organization.slug),
        dedupeKey: `security:apikey-revoke:${row.id}`,
      }),
    ),
  );
  return new NextResponse(null, { status: 204 });
}
