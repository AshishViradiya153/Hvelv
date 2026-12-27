import type { MemberRole } from "@hvelv/db";

import {
  createDocsBulkSchema,
  executeCreateDocsBulk,
} from "@/features/documents/server/processing/executeCreateDocsBulk";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { ApiError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody } from "@/lib/api/utils";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export interface DocumentsBulkArgs {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  role: MemberRole;
}

async function createDocumentsBulkCore(
  request: NextRequest,
  context: DocumentsBulkArgs,
) {
  await enforcePublicRateLimit({
    request,
    bucket: "documents-bulk-create",
    limit: 20,
    windowSeconds: 60,
    secondaryId: context.organizationId,
  });
  const body = await readJsonBody(request);
  // .parse throws ZodError -> central 422 with field details (contract).
  const data = createDocsBulkSchema.parse(body);

  // Library uploads require the role key; personal uploads are exempt
  // (ownership + plan gates run inside executeCreateDocsBulk).
  if (data.space !== "personal") {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to perform this action.",
    });
  }

  const result = await executeCreateDocsBulk(
    {
      user: {
        id: context.userId,
        email: context.userEmail,
        name: context.userEmail || context.userId,
      },
      organizationId: context.organizationId,
      roomActor: {
        userId: context.userId,
        scope: contentScopeForRole(context.role),
      },
    },
    data,
  );

  if (!result.success) {
    throw new ApiError({
      code: "bad_request",
      message: result.error ?? "Failed to create documents",
    });
  }

  enqueueWebhooks(context.organizationId, result.dispatches ?? []);

  return result.data;
}

export async function createDocumentsBulkV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json(
    {
      data: await createDocumentsBulkCore(request, {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        userEmail: context.userEmail,
        role: actor.role,
      }),
    },
    { status: 201 },
  );
}
