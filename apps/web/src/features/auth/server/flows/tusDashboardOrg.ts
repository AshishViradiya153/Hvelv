import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { parseOrganizationId } from "@hvelv/shared/lib/ids";

import { rejectCrossSiteRequest } from "@/features/auth/server/session/cookies/csrfProtection";
import {
  resolveOrgContext,
  resolvePrincipal,
} from "@/features/auth/server/session/gateway";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { privateResponse, requestId } from "@/lib/api/utils";
import {
  decodeTusId,
  TUS_DASHBOARD_PATH,
  tusIdFromUrl,
} from "@/lib/storage/tusKey";
import { orgIdFromTusObjectKey } from "@/lib/utils/awsRegion";

export function dashboardTusId(url: string): string | null {
  return tusIdFromUrl(url, TUS_DASHBOARD_PATH);
}

export function objectKeyFromTusId(encoded: string): string {
  const key = decodeTusId(encoded);
  if (!key) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid upload id",
    });
  }
  return key;
}

const READ_METHODS = new Set(["GET", "HEAD"]);

async function resolveDashboardOrg(
  request: NextRequest,
): Promise<
  | { ok: true; context: OrganizationContext }
  | { ok: false; response: NextResponse }
> {
  const method = request.method.toUpperCase();
  const principal = await resolvePrincipal(request.headers, method);
  const authoritative = !READ_METHODS.has(method);
  const encoded = dashboardTusId(request.url);

  if (encoded) {
    const objectKey = objectKeyFromTusId(encoded);
    const organizationId = parseOrganizationId(
      orgIdFromTusObjectKey(objectKey) ?? "",
    );
    if (!organizationId) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid upload object key",
      });
    }
    return resolveOrgContext({
      userId: principal.userId,
      userEmail: principal.userEmail,
      sessionId: principal.sessionId,
      sessionCreatedAt: principal.sessionCreatedAt,
      organizationId,
      slug: null,
      fallbackOrganizationId: null,
      useFallback: false,
      authoritative,
    });
  }

  const organizationId = parseOrganizationId(
    request.nextUrl.searchParams.get("organizationId") ?? "",
  );
  const slug = request.nextUrl.searchParams.get("slug")?.trim() || null;

  return resolveOrgContext({
    userId: principal.userId,
    userEmail: principal.userEmail,
    sessionId: principal.sessionId,
    sessionCreatedAt: principal.sessionCreatedAt,
    organizationId,
    slug,
    fallbackOrganizationId: null,
    useFallback: false,
    authoritative,
  });
}

export function withDashboardTusAuth(
  handler: (
    request: NextRequest,
    context: OrganizationContext,
  ) => Promise<NextResponse>,
): (request: NextRequest) => Promise<NextResponse> {
  return async (request: NextRequest) => {
    let organization: OrganizationContext | undefined;
    try {
      rejectCrossSiteRequest(request);
      const orgResult = await resolveDashboardOrg(request);
      if (!orgResult.ok) {
        return privateResponse(orgResult.response);
      }
      organization = orgResult.context;
      if (!READ_METHODS.has(request.method.toUpperCase())) {
        throw new ApiError({
          code: "forbidden",
          message: "You do not have permission to upload files",
        });
      }
      return privateResponse(await handler(request, organization));
    } catch (error) {
      return privateResponse(
        handleAndReturnError(error, new Headers(), {
          organizationId: organization?.organizationId,
          userId: organization?.userId,
          method: request.method,
          url: request.nextUrl.pathname,
          requestId: requestId(request.headers),
        }),
      );
    }
  };
}
