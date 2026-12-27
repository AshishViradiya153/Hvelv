import {
  buildTagsEtag,
  getTags,
  getTagsVersion,
} from "@/features/content/server/queries/tags";
import { createTagCore } from "@/features/tags/server/tagCrud";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { createTagSchema } from "@hvelv/shared/api/schemas/v1-writes";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import { ApiError } from "@/lib/api/errors";
import { etagSnapshot } from "@/lib/api/etagSnapshot";
import { readJsonBody } from "@/lib/api/utils";
import { apiActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

import { toTag } from "./toTag";

type AuditActor = RecordAuditLogOptions["actor"];

async function listTagsCore(
  request: NextRequest,
  organizationId: string,
): Promise<
  | { notModified: true; etag: string }
  | {
      notModified: false;
      tags: Awaited<ReturnType<typeof getTags>>;
      total: number;
      etag: string;
    }
> {
  const snapshot = await etagSnapshot({
    ifNoneMatch: request.headers.get("if-none-match"),
    readVersion: () => getTagsVersion(organizationId),
    buildEtag: buildTagsEtag,
    fetchRows: () => getTags({ organizationId }),
  });
  if (snapshot.notModified) {
    return { notModified: true, etag: snapshot.etag };
  }
  return {
    notModified: false,
    tags: snapshot.rows,
    total: snapshot.version.count,
    etag: snapshot.etag,
  };
}

export async function listTagsV1(request: NextRequest, context: ApiKeyContext) {
  assertOrgScoped(actorFromApiKey(context));
  const result = await listTagsCore(request, context.organizationId);
  if (result.notModified) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: result.etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }
  return NextResponse.json(
    {
      data: {
        tags: result.tags,
        total: result.total,
        etag: result.etag,
      },
    },
    {
      headers: {
        ETag: result.etag,
        "Cache-Control": "private, no-cache",
      },
    },
  );
}

async function createTagWithAudit(args: {
  organizationId: string;
  name: string;
  color: string | null | undefined;
  actor: AuditActor;
}) {
  let result: Awaited<ReturnType<typeof createTagCore>>;
  try {
    // Cap + name-claim run inside createTagCore in one tx (cap lock + recount).
    result = await createTagCore(args.organizationId, {
      name: args.name,
      color: args.color,
    });
  } catch (error) {
    if (isCapError(error)) {
      throw new ApiError({ code: "exceeded_limit", message: error.message });
    }
    throw error;
  }

  if (!result.ok) {
    if (result.error === "conflict") {
      throw new ApiError({
        code: "conflict",
        message: "A tag with this name already exists",
      });
    }
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to create tag",
    });
  }

  const { tag } = result.data;
  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "TAG_CREATED",
      actor: args.actor,
      targets: [{ type: "tag", id: tag.id, metadata: { name: tag.name } }],
    },
    "tag-created",
  );
  return tag;
}

export async function createTagV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const body = await readJsonBody(request);
  const data = createTagSchema.parse(body);
  const tag = await createTagWithAudit({
    organizationId: context.organizationId,
    name: data.name,
    color: data.color,
    actor: apiActor(context),
  });
  return NextResponse.json({ data: toTag(tag) }, { status: 201 });
}
