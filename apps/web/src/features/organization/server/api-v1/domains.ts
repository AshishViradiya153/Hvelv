import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiKeyContext,
} from "@/features/auth/server";
import {
  deleteDomainCore,
  getDomainCore,
  updateDomainCore,
} from "@/lib/api/handlers/domains/[domain]/handlers";
import { setPrimaryDomainCore } from "@/lib/api/handlers/domains/[domain]/primary/handlers";
import { validateDomainCore } from "@/lib/api/handlers/domains/[domain]/validate/handlers";
import {
  getDomainVerificationStatusCore,
  verifyDomainCore,
} from "@/lib/api/handlers/domains/[domain]/verify/handlers";
import {
  resolveDomainConnectStateCore,
  startDomainConnectCore,
} from "@/lib/api/handlers/domains/domain-connect/handlers";
import {
  createDomainCore,
  type DomainActorArgs,
} from "@/lib/api/handlers/domains/handlers";
import {
  listDomainsCursorV1,
  listDomainsOffsetV1,
} from "@/lib/api/handlers/domains/listV1";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { apiActor } from "@/lib/audit/auditActor";

/** Bearer actor args (no session fabrication); audit provenance is the key. */
function bearerDomainArgs(context: ApiKeyContext): DomainActorArgs {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return {
    organizationId: context.organizationId,
    organizationSlug: context.organization.slug,
    userId: actor.userId,
    role: actor.role,
    auditActor: apiActor(context),
  };
}

/** Cursor list lives in the lib handler layer (v1 adapters stay DB-free); session transport serves
 * the dashboard's offset contract instead (cursor schema would reject its page params). */
export function listDomainsV1(request: NextRequest, context: ApiKeyContext) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return context.transport === "session"
    ? listDomainsOffsetV1(request, actor)
    : listDomainsCursorV1(request, actor);
}

export async function createDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json(
    { data: await createDomainCore(request, bearerDomainArgs(context)) },
    { status: 201 },
  );
}

export async function getDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await getDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function updateDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await updateDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function deleteDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await deleteDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function validateDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await validateDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function getDomainVerificationStatusV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await getDomainVerificationStatusCore(
      request,
      bearerDomainArgs(context),
      {
        ...params,
        domain: routeParam(params, "domain"),
      },
    ),
  });
}

export async function verifyDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await verifyDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function setPrimaryDomainV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await setPrimaryDomainCore(request, bearerDomainArgs(context), {
      ...params,
      domain: routeParam(params, "domain"),
    }),
  });
}

export async function startDomainConnectV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json(
    { data: await startDomainConnectCore(request, bearerDomainArgs(context)) },
    { status: 201 },
  );
}

export async function resolveDomainConnectStateV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json({
    data: await resolveDomainConnectStateCore(
      request,
      bearerDomainArgs(context),
    ),
  });
}
