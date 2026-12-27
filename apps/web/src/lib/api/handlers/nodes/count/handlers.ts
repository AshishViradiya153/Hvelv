import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { countPlanResource } from "@/features/billing/server/assertPlanLimit";

export async function getOrgFolderCountV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const count = await countPlanResource(context.organizationId, "folders");
  return NextResponse.json({ data: { count } });
}
