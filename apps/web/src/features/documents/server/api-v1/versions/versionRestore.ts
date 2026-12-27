import { createHash } from "node:crypto";

import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { assertFeatureAllowed } from "@/features/billing/server";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { restoreDocumentVersion } from "@/features/documents/server/versions/restoreDocumentVersion";
import { emitRestoreEffects } from "@/features/documents/server/versions/restoreEffects";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";

export async function restoreVersionV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  if (actor.linkIds || actor.dataroomIds) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }

  const documentId = routeParam(params, "id");
  const versionId = routeParam(params, "versionId");
  const doc = await findDocument(actor, documentId);
  if (!doc) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  await assertFeatureAllowed(
    context.organizationId,
    "versionRestore",
    "Version restore requires the Business plan. Upgrade to restore previous versions.",
  );

  const ifMatch = ifMatchVersion(request);
  if (ifMatch === null) {
    throw new ApiError({
      code: "bad_request",
      message: "If-Match is required for version restore",
    });
  }

  const idempotencyKey = request.headers.get("Idempotency-Key");
  const idempotencyKeyHash = idempotencyKey
    ? createHash("sha256")
        .update(
          `${context.organizationId}:${context.apiKeyId}:${context.userId}:${idempotencyKey}`,
        )
        .digest("hex")
    : null;

  const result = await restoreDocumentVersion({
    organizationId: context.organizationId,
    documentId,
    versionId,
    actorId: context.userId,
    actorKind: "API_KEY",
    reasonCode: "api_restore",
    source: "v1_api",
    idempotencyKeyHash,
    expectedRowVersion: ifMatch,
  });

  const roomIds = result.noOp
    ? []
    : await emitRestoreEffects({
        organizationId: context.organizationId,
        actor: { kind: "api_key", context, request },
        result,
      });

  return NextResponse.json({
    data: {
      affectedRoomIds: roomIds,
      operationId: result.operationId,
      previousVersionId: result.previousVersionId,
      previousVersionNumber: result.previousVersionNumber,
      targetVersionId: result.targetVersionId,
      targetVersionNumber: result.targetVersionNumber,
      noOp: result.noOp,
      document: result.document,
    },
  });
}
