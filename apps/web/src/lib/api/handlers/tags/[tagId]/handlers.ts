import { deleteTagCore, updateTagCore } from "@/features/tags/server/tagCrud";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { updateTagSchema } from "@hvelv/shared/api/schemas/v1-writes";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { apiActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";
import { isUuid } from "@/lib/utils/isUuid";

import { toTag } from "../toTag";

type AuditActor = RecordAuditLogOptions["actor"];

async function getTagCore(organizationId: string, tagId: string) {
  if (!isUuid(tagId)) {
    throw new ApiError({ code: "not_found", message: "Tag not found" });
  }
  const tag = await db.query.Tag.findFirst({
    where: { id: tagId, organizationId },
  });
  if (!tag) {
    throw new ApiError({ code: "not_found", message: "Tag not found" });
  }
  return tag;
}

export async function getTagV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const tag = await getTagCore(
    context.organizationId,
    routeParam(params, "id"),
  );
  return NextResponse.json({ data: toTag(tag) });
}

async function updateTagWithAudit(args: {
  organizationId: string;
  tagId: string;
  name: string | undefined;
  color: string | null | undefined;
  actor: AuditActor;
}) {
  if (!isUuid(args.tagId)) {
    throw new ApiError({ code: "not_found", message: "Tag not found" });
  }
  const result = await updateTagCore(args.organizationId, {
    tagId: args.tagId,
    name: args.name,
    color: args.color,
  });
  if (!result.ok) {
    if (result.error === "conflict") {
      throw new ApiError({
        code: "conflict",
        message: "A tag with this name already exists",
      });
    }
    throw new ApiError({
      code: "not_found",
      message: "Tag not found",
    });
  }
  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "TAG_UPDATED",
      actor: args.actor,
      targets: [
        {
          type: "tag",
          id: result.data.tag.id,
          metadata: { name: result.data.tag.name },
        },
      ],
    },
    "tag-updated",
  );
  return result.data.tag;
}

export async function updateTagV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const body = await readJsonBody(request);
  const data = updateTagSchema.parse(body);
  const tag = await updateTagWithAudit({
    organizationId: context.organizationId,
    tagId: routeParam(params, "id"),
    name: data.name,
    color: data.color,
    actor: apiActor(context),
  });
  return NextResponse.json({ data: toTag(tag) });
}

async function deleteTagWithAudit(args: {
  organizationId: string;
  tagId: string;
  actor: AuditActor;
}) {
  if (!isUuid(args.tagId)) {
    throw new ApiError({ code: "not_found", message: "Tag not found" });
  }
  const result = await deleteTagCore(args.organizationId, args.tagId);
  if (!result.ok) {
    throw new ApiError({
      code: "not_found",
      message: "Tag not found",
    });
  }
  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "TAG_DELETED",
      actor: args.actor,
      targets: [{ type: "tag", id: args.tagId }],
    },
    "tag-deleted",
  );
}

export async function deleteTagV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const tagId = routeParam(params, "id");
  await deleteTagWithAudit({
    organizationId: context.organizationId,
    tagId,
    actor: apiActor(context),
  });
  return NextResponse.json({ data: { id: tagId, deleted: true } });
}
