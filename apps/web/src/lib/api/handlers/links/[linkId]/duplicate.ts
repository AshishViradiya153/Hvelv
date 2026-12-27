import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { nanoid } from "nanoid";

import { db } from "@hvelv/db";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { isAdmin } from "@/features/auth/shared/roles";
import { toLink } from "@/features/links/server/api-v1/schema";
import { duplicateLinkCore } from "@/features/links/server/core/linkCrud";
import { buildLinkDispatch } from "@/features/links/server/core/linkDispatch";
import {
  findLink,
  linkCarriesProtection,
} from "@/features/links/server/links.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { resolveAuditUser } from "@/lib/audit/auditActor";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export async function duplicateLinkV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const linkId = routeParam(params, "id");
  const accessible = await findLink(actor, linkId);
  if (!accessible) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  const originalLink = await db.query.Link.findFirst({
    where: { id: linkId, organizationId: actor.organizationId },
    with: {
      LinkTags: { columns: { tagId: true } },
      CustomFields: { orderBy: { orderIndex: "asc" } },
    },
  });
  if (!originalLink) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  if (linkCarriesProtection(originalLink) && !isAdmin(actor.role)) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to duplicate a protected link",
    });
  }
  if (originalLink.isArchived || !originalLink.isActive) {
    throw new ApiError({
      code: "forbidden",
      message:
        "You do not have permission to reactivate this link by duplicating it",
    });
  }
  const newName = originalLink.name ? `${originalLink.name} (copy)` : null;
  const newKey =
    originalLink.linkType === "FILE_REQUEST_LINK" || originalLink.domainId
      ? nanoid(10).toLowerCase()
      : null;

  const duplicateResult = await db.transaction(async (tx) => {
    const link = await duplicateLinkCore(
      tx,
      {
        ...originalLink,
        tags: originalLink.LinkTags,
        customFields: originalLink.CustomFields.map((field) => ({
          type: field.type,
          identifier: field.identifier,
          label: field.label,
          placeholder: field.placeholder,
          required: field.required,
          options: field.options ?? [],
        })),
      },
      actor.organizationId,
      { userId: actor.userId, scope: actor.scope },
      { name: newName, key: newKey },
    );
    const dupDispatch = await buildLinkDispatch({
      tx,
      organizationId: actor.organizationId,
      action: "duplicated",
      link,
      userId: actor.userId,
    });
    return { link, dupDispatch };
  });

  enqueueWebhooks(actor.organizationId, duplicateResult.dupDispatch);
  const auditUserRow = await resolveAuditUser(actor.userId);
  auditLink(
    actor.organizationId,
    auditUserRow,
    {
      id: duplicateResult.link.id,
      name: duplicateResult.link.name,
      dataRoomId: duplicateResult.link.dataRoomId,
      linkType: duplicateResult.link.linkType,
    },
    LINK_ACT.created,
  );
  const duplicated = await findLink(actor, duplicateResult.link.id);
  if (!duplicated) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json(
    { data: toLink(duplicated) },
    {
      status: 201,
      headers: { Location: `/api/v1/links/${duplicateResult.link.id}` },
    },
  );
}
