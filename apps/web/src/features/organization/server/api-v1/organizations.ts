import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { assertOrgScoped, type ApiActor } from "@/features/auth/server";
import { updateOrganizationFields } from "@/lib/api/handlers/organizations/updateOrgFields";
import { readJsonBody } from "@/lib/api/utils";

/** PATCH /v1/organizations/current — settings field-map enforced in the service. */
export async function updateOrgV1(request: NextRequest, actor: ApiActor) {
  assertOrgScoped(actor);
  const organization = await updateOrganizationFields({
    organizationId: actor.organizationId,
    role: actor.role,
    actorUserId: actor.userId,
    actorApiKeyId: actor.apiKeyId ?? null,
    body: await readJsonBody(request),
  });
  return NextResponse.json({ data: organization });
}
