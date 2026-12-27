import { NextResponse, type NextRequest } from "next/server";

import {
  actorFromApiKey,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { updateOrgV1 } from "@/features/organization/server";
import type { RouteParams } from "@/lib/api/routeParams";
import { normalizeTimeZone } from "@/lib/localization/tz";

async function getCurrent(_request: NextRequest, context: ApiKeyContext) {
  return NextResponse.json({
    data: {
      id: context.organizationId,
      name: context.organization.name,
      slug: context.organization.slug,
      timezone:
        normalizeTimeZone(context.organization.timezone) ??
        context.organization.timezone,
    },
  });
}

export const GET = withGateway(getCurrent, {
  endpoint: "GET /v1/organizations/current",
  bucket: "organizations",
});

export const PATCH = withGateway(
  async (request: NextRequest, context: ApiKeyContext, _params: RouteParams) =>
    updateOrgV1(request, actorFromApiKey(context)),
  {
    endpoint: "PATCH /v1/organizations/current",
    bucket: "organizations",
  },
);
