import type { MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  getAgreementOptions,
  getAgreements,
} from "@/features/content/server/queries/shared/agreements";
import {
  readPageParams,
  resolveDateFilterFromKeys,
} from "@/features/content/shared/tables/params/tableParams";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { parseUuidListParam } from "@/lib/api/placementParams";
import { readBooleanParam } from "@/lib/api/queryParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";
import { isUuid } from "@/lib/utils/isUuid";

/** Structural core args: both transports supply these (no session fabrication). */
export interface AgreementsContext {
  organizationId: string;
  userId: string;
  role: MemberRole;
  organizationTimezone: string | null;
}

async function listAgreementsCore(
  request: NextRequest,
  context: AgreementsContext,
) {
  const searchParams = request.nextUrl.searchParams;
  const includeAgreementIdsParam = searchParams.get("includeAgreementIds");
  const includeAgreementIds = includeAgreementIdsParam
    ? parseUuidListParam(includeAgreementIdsParam, "includeAgreementIds", {
        max: MAX_FILTER_IDS,
      })
    : undefined;
  const scopedAgreementIds = includeAgreementIds;
  const isArchived = readBooleanParam(searchParams, "isArchived") ?? false;
  const { page, perPage } = readPageParams(searchParams);
  const name = searchParams.get("name") || undefined;
  const agreementsKeys = QUERY_KEYS.agreements;
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const createdAt = resolveDateFilterFromKeys(
    searchParams,
    {
      from: agreementsKeys.createdFrom,
      to: agreementsKeys.createdTo,
    },
    timezoneBoundResolver(timeZone),
  );
  const ownerId = searchParams.get(agreementsKeys.owner)?.trim() || undefined;
  // Owner is a uuid column: a malformed filter must 400, never reach Postgres.
  if (ownerId && !isUuid(ownerId)) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid owner filter.",
    });
  }
  const hasLinksOnly =
    readBooleanParam(searchParams, agreementsKeys.hasLinks) ?? false;
  const sort = searchParams.get("sort") || undefined;

  const result = await getAgreements({
    organizationId: context.organizationId,
    ownOnlyUserId: undefined,
    callerUserId: context.userId,
    callerScope: contentScopeForRole(context.role),
    page,
    perPage,
    isArchived,
    name,
    includeAgreementIds: scopedAgreementIds,
    createdAt,
    ownerId,
    hasLinksOnly,
    sort,
  });

  return result;
}

export async function listAgreementsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await listAgreementsCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      organizationTimezone: context.organization.timezone,
    }),
  });
}

async function listAgreementOptionsCore(
  request: NextRequest,
  context: AgreementsContext,
) {
  const searchParams = request.nextUrl.searchParams;
  const includeIds = parseUuidListParam(
    searchParams.get("includeIds"),
    "includeIds",
    { max: MAX_FILTER_IDS },
  );

  const result = await getAgreementOptions({
    organizationId: context.organizationId,
    search: searchParams.get("search")?.trim() || undefined,
    ownOnlyUserId: undefined,
    callerUserId: context.userId,
    callerScope: contentScopeForRole(context.role),
    ...(includeIds.length ? { includeIds } : {}),
  });
  return result;
}

export async function listAgreementOptionsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await listAgreementOptionsCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      organizationTimezone: context.organization.timezone,
    }),
  });
}
