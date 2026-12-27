import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { createGroupBodySchema } from "@hvelv/shared/api/schemas/groups";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toGroup } from "@/features/sharing/server/groups/api-v1/schema";
import { createGroup } from "@/features/sharing/server/groups/groups.service";
import { readJsonBody } from "@/lib/api/utils";

export async function createGroupV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const body = createGroupBodySchema.parse(await readJsonBody(request));
  const group = await createGroup(actorFromApiKey(context), {
    name: body.name,
    description: body.description,
    dataroomId: body.dataroomId,
    allowForEveryone: body.allowForEveryone,
  });
  return NextResponse.json(
    { data: toGroup(group) },
    { status: 201, headers: { Location: `/api/v1/groups/${group.id}` } },
  );
}
