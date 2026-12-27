import { getAllBrandKits } from "@/features/content/server/queries/shared/brandKits";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

export async function listBrandKitsV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const brandKits = await getAllBrandKits(context.organizationId);
  return NextResponse.json({
    data: { brandKits, total: brandKits.length },
  });
}
