import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { db, type MemberRole } from "@hvelv/db";
import {
  asOrganizationId,
  asSessionId,
  asUserId,
  parseOrganizationId,
  type OrganizationId,
  type SessionId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import { checkPendingInvitation } from "@/features/auth/server/invitations/checkPendingInvitation";
import { rejectCrossSiteRequest } from "@/features/auth/server/session/cookies/csrfProtection";
import { getSessionByHeaders } from "@/features/auth/server/session/core/getSessionByHeaders";
import { resolveMembership } from "@/features/auth/server/session/gateway/resolveOrgMembership";
import { roleDenial } from "@/features/auth/shared/roles";
import { assertOrgAccessAllowed } from "@/features/billing/server";
import { assertDeclaredBodySize, MAX_JSON_BYTES } from "@/lib/api/bodyLimit";
import type {
  DocumentAccessContext,
  OrganizationContext,
  RoomAccessContext,
  SessionOrganizationContext,
  UserSessionContext,
} from "@/lib/api/context";
import { resolveDataroomForAccess } from "@/lib/api/dataroomOwnership";
import {
  resolveDocumentForAccess,
  resolveTrashedDoc,
} from "@/lib/api/documentOwnership";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { ROW_VERSION_HEADER } from "@/lib/api/etagSnapshot";
import { executeWithIdempotency } from "@/lib/api/idempotency";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { SESSION_TRANSPORT, TRANSPORT_HEADER } from "@/lib/api/transport";
import { privateResponse, requestId } from "@/lib/api/utils";
import { checkApiVersion, stampApiVersion } from "@/lib/api/versionHeaders";

type AuthSession = NonNullable<
  Awaited<ReturnType<typeof getSessionByHeaders>>
> & {
  session: {
    id: string;
    activeOrganizationId: string | null;
    createdAt: Date;
  };
};

type AuthScope = "user" | "org" | "room" | "document" | "public";

type RateLimitBudget = {
  bucket: string;
  limit: number;
  windowSeconds: number;
  /** Redis absent: 503 in prod unless dev/test or RATE_LIMIT_ALLOW_FAIL_OPEN. Eval throws: opt-in rejects. */
  failClosed?: boolean | undefined;
};

/** Default budget for read routes that query analytics (Tinybird/DB scans). */
const ANALYTICS_RATE_LIMIT: RateLimitBudget = {
  bucket: "session:analytics:read",
  limit: 60,
  windowSeconds: 60,
};

/** Default session budget: bursts allowed, stolen cookie stays bounded.
 * Fails open on limiter outage (abuse control, not a credential gate). */
const DEFAULT_SESSION_RATE_LIMIT: RateLimitBudget = {
  bucket: "session:default",
  limit: 600,
  windowSeconds: 60,
  failClosed: false,
};

const READ_METHODS = new Set(["GET", "HEAD"]);

export type WithAuthOptions = {
  scope: AuthScope;
  /** Minimum role required; defaults to "member" (any org member). */
  minRole?: MemberRole | undefined;
  /** Only the organization owner may proceed. */
  ownerOnly?: boolean | undefined;
  /** Document scope: `?trashed=1` resolves via the trashed ACL (preview only). */
  allowTrashedDocument?: boolean | undefined;
  personalExempt?: boolean | undefined;
  requireIdempotencyKey?: boolean | undefined;
  processingTtlSeconds?: number | undefined;
  maxBodyBytes?: number | undefined;
  /** Override the default session budget; "analytics" selects the 60/min read budget, false opts out. */
  rateLimit?: RateLimitBudget | "analytics" | false | undefined;
};
type AuthHandler<C, P extends RouteParams> = (
  request: NextRequest,
  context: C,
  params: P,
) => Promise<NextResponse>;

type PublicHandler<P extends RouteParams = RouteParams> = (
  request: NextRequest,
  routeContext?: { params?: Promise<P> | undefined },
) => Promise<NextResponse | Response>;

type RouteExport<P extends RouteParams> = (
  request: NextRequest,
  routeContext?: { params?: Promise<P> | undefined },
) => Promise<NextResponse>;

function orgLocator(request: NextRequest): {
  organizationId: string | null;
  slug: string | null;
} {
  const rawOrganizationId = request.nextUrl.searchParams.get("organizationId");
  const organizationId = rawOrganizationId
    ? parseOrganizationId(rawOrganizationId)
    : null;
  if (organizationId) return { organizationId, slug: null };
  // Present-but-unparseable: propagate the raw value so resolveMembership
  // returns bad_request instead of silently falling back to slug/active org.
  if (rawOrganizationId) {
    return {
      organizationId: rawOrganizationId,
      slug: null,
    };
  }
  const slug = request.nextUrl.searchParams.get("slug")?.trim();
  return { organizationId: null, slug: slug || null };
}

function assertRequest(request: NextRequest, maxBodyBytes?: number): void {
  checkApiVersion(request);
  // Session-only v1 routes enforce the same transport declaration as withGateway.
  if (request.nextUrl.pathname.startsWith("/api/v1/")) {
    if (
      request.headers.has("authorization") ||
      request.headers.get(TRANSPORT_HEADER)?.trim().toLowerCase() !==
        SESSION_TRANSPORT
    ) {
      throw new ApiError({
        code: "unauthorized",
        message: "Authentication required",
      });
    }
  }
  rejectCrossSiteRequest(request);
  assertDeclaredBodySize(request, maxBodyBytes ?? MAX_JSON_BYTES);
}

function defaultNoStore(response: Response): Response {
  if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

function assertRole(
  context: OrganizationContext,
  options: Pick<WithAuthOptions, "minRole" | "ownerOnly" | "personalExempt">,
  request?: NextRequest,
): void {
  const personalSkip =
    options.personalExempt === true &&
    request?.nextUrl.searchParams.get("space") === "personal";
  const denial = roleDenial(context.role, {
    minRole: personalSkip ? undefined : options.minRole,
    ownerOnly: options.ownerOnly,
  });
  if (denial === "owner") {
    throw new ApiError({
      code: "forbidden",
      message: "Only the organization owner can perform this action",
    });
  }
  if (denial === "role") {
    throw new ApiError({
      code: "forbidden",
      message: "Insufficient organization permissions",
    });
  }
}

/** Analytics routes declare intent; every other authenticated route gets the default budget. */
function resolveRateLimit(
  options: WithAuthOptions,
  request: NextRequest,
): RateLimitBudget | undefined {
  const configured = options.rateLimit;
  if (configured === false) return undefined;
  if (configured === "analytics") {
    return READ_METHODS.has(request.method.toUpperCase())
      ? ANALYTICS_RATE_LIMIT
      : DEFAULT_SESSION_RATE_LIMIT;
  }
  return configured ?? DEFAULT_SESSION_RATE_LIMIT;
}

async function enforceSessionRateLimit(
  rateLimit: RateLimitBudget,
  org: OrganizationContext | undefined,
  user: UserSessionContext | undefined,
): Promise<Record<string, string>> {
  return enforceRateLimit({
    namespace: "internal",
    identifier: org
      ? `org:${org.organizationId}:user:${org.userId}`
      : `user:${user?.userId ?? "unknown"}`,
    bucket: rateLimit.bucket,
    limit: rateLimit.limit,
    windowSeconds: rateLimit.windowSeconds,
    failClosed: rateLimit.failClosed ?? true,
  });
}

/** Mirrors better-auth `freshAge`: step-up actions need a recent session,
 *  so a stolen long-lived cookie cannot delete account/org or read secrets. */
export const FRESH_SESSION_MAX_AGE_SEC = 60 * 15;

export function isFreshSession(
  sessionCreatedAt: Date,
  now: Date = new Date(),
): boolean {
  const ageMs = now.getTime() - sessionCreatedAt.getTime();
  return ageMs >= 0 && ageMs <= FRESH_SESSION_MAX_AGE_SEC * 1000;
}

/** Strip internal row-version header; surface as plain ETag on GET/HEAD 200. */
function applyRowVersionEtag(
  response: { headers: Headers; status: number },
  method: string,
): void {
  const rowVersion = response.headers.get(ROW_VERSION_HEADER);
  response.headers.delete(ROW_VERSION_HEADER);
  if (
    rowVersion !== null &&
    (method === "GET" || method === "HEAD") &&
    response.status === 200 &&
    !response.headers.has("ETag")
  ) {
    response.headers.set("ETag", `"${rowVersion}"`);
  }
}

export async function resolvePrincipal(
  headers: Headers,
  method?: string,
): Promise<{
  userId: UserId;
  sessionId: SessionId;
  userEmail: string;
  userName: string;
  activeOrganizationId: OrganizationId | null;
  sessionCreatedAt: Date;
  twoFactorEnabled: boolean;
}> {
  const session = (await getSessionByHeaders(headers, {
    method,
  })) as AuthSession | null;

  if (!session) {
    throw new ApiError({
      code: "unauthorized",
      message: "Authentication required",
    });
  }

  return {
    userId: asUserId(session.user.id),
    sessionId: asSessionId(session.session.id),
    userEmail: session.user.email,
    userName: session.user.name,
    activeOrganizationId: session.session.activeOrganizationId
      ? asOrganizationId(session.session.activeOrganizationId)
      : null,
    sessionCreatedAt: session.session.createdAt,
    twoFactorEnabled:
      (session.user as { twoFactorEnabled?: boolean | undefined })
        .twoFactorEnabled === true,
  };
}

/** Org-mandated 2FA: `twoFactorRequired` flag inside org metadata JSON. */
export function orgRequiresTwoFactor(
  metadata: string | null | undefined,
): boolean {
  if (!metadata) return false;
  try {
    const parsed: unknown = JSON.parse(metadata);
    return (
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed as Record<string, unknown>)["twoFactorRequired"] === true
    );
  } catch {
    return false;
  }
}

/** DB flag, never the 60s cookie cache: mandate changes apply at once. */
export async function userTwoFactorEnabledDb(userId: string): Promise<boolean> {
  const user = await db.query.User.findFirst({
    columns: { twoFactorEnabled: true },
    where: { id: userId },
  });
  return user?.twoFactorEnabled === true;
}

async function assertTwoFactorMandateMet(
  metadata: string | null | undefined,
  userId: string,
): Promise<void> {
  if (!orgRequiresTwoFactor(metadata)) return;
  if (!(await userTwoFactorEnabledDb(userId))) {
    throw new ApiError({
      code: "two_factor_required",
      message:
        "Two-factor authentication is required for this organization. Enable it in your account security settings.",
    });
  }
}

export async function resolveOrgContext(input: {
  userId: UserId;
  userEmail: string;
  sessionId: SessionId;
  sessionCreatedAt?: Date | undefined;
  organizationId?: OrganizationId | string | null | undefined;
  slug?: string | null | undefined;
  fallbackOrganizationId?: OrganizationId | null | undefined;
  useFallback: boolean;
  authoritative?: boolean | undefined;
}): Promise<
  | { ok: true; context: SessionOrganizationContext }
  | { ok: false; response: NextResponse }
> {
  const resolved = await resolveMembership({
    userId: input.userId,
    organizationId: input.organizationId,
    slug: input.slug,
    fallbackOrganizationId: input.fallbackOrganizationId ?? null,
    useFallback: input.useFallback,
    authoritative: input.authoritative,
  });

  if (resolved.status === "bad_request") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid organization ID",
    });
  }
  if (resolved.status === "missing_org_id") {
    throw new ApiError({
      code: "bad_request",
      message: "Organization ID is required",
    });
  }

  // Missing and forbidden orgs answer identically (anti-enumeration).
  if (resolved.status === "org_missing" || resolved.status === "forbidden") {
    const invitation = await checkPendingInvitation({
      userEmail: input.userEmail,
      ...(resolved.status === "forbidden"
        ? { organizationId: resolved.organizationId }
        : { slug: input.slug ?? undefined }),
    });
    if (invitation) return { ok: false, response: invitation };
    throw new ApiError({
      code: "not_found",
      message: "Organization not found",
    });
  }

  const { membership } = resolved;
  await assertTwoFactorMandateMet(
    membership.organization.metadata,
    input.userId,
  );
  return {
    ok: true,
    context: {
      type: "session",
      userId: input.userId,
      sessionId: input.sessionId,
      sessionCreatedAt: input.sessionCreatedAt,
      userEmail: input.userEmail,
      organizationId: membership.organizationId,
      organization: membership.organization,
      role: membership.role,
    },
  };
}

async function orgFromRequest(request: NextRequest): Promise<
  | {
      ok: true;
      context: SessionOrganizationContext;
    }
  | { ok: false; response: NextResponse }
> {
  const principal = await resolvePrincipal(
    request.headers,
    request.method.toUpperCase(),
  );
  const { organizationId, slug } = orgLocator(request);
  const useFallback = READ_METHODS.has(request.method.toUpperCase());
  const result = await resolveOrgContext({
    userId: principal.userId,
    userEmail: principal.userEmail,
    sessionId: principal.sessionId,
    sessionCreatedAt: principal.sessionCreatedAt,
    organizationId,
    slug,
    fallbackOrganizationId: principal.activeOrganizationId,
    useFallback,
    authoritative: !useFallback,
  });
  return result;
}

async function userFromRequest(
  request: NextRequest,
): Promise<UserSessionContext> {
  const principal = await resolvePrincipal(
    request.headers,
    request.method.toUpperCase(),
  );
  return {
    type: "user",
    userId: principal.userId,
    userEmail: principal.userEmail,
    userName: principal.userName,
  };
}

export function withAuth<P extends RouteParams = RouteParams>(
  handler: AuthHandler<UserSessionContext, P>,
  options: WithAuthOptions & { scope: "user" },
): RouteExport<P>;
export function withAuth<P extends RouteParams = RouteParams>(
  handler: AuthHandler<OrganizationContext, P>,
  options: WithAuthOptions & { scope: "org" },
): RouteExport<P>;
export function withAuth<P extends RouteParams = RouteParams>(
  handler: AuthHandler<RoomAccessContext, P>,
  options: WithAuthOptions & { scope: "room" },
): RouteExport<P>;
export function withAuth<P extends RouteParams = RouteParams>(
  handler: AuthHandler<DocumentAccessContext, P>,
  options: WithAuthOptions & { scope: "document" },
): RouteExport<P>;
export function withAuth<P extends RouteParams = RouteParams>(
  handler: PublicHandler<P>,
  options: WithAuthOptions & { scope: "public" },
): PublicHandler<P>;
export function withAuth<P extends RouteParams = RouteParams>(
  handler: AuthHandler<never, P> | PublicHandler<P>,
  options: WithAuthOptions,
): RouteExport<P> | PublicHandler<P> {
  if (options.scope === "public" && options.rateLimit) {
    // Never silently ignore a declared budget on a public route.
    throw new Error("withAuth: rateLimit is not supported for public scope");
  }
  if (options.scope === "public") {
    const publicHandler: PublicHandler<P> = async (request, routeContext) => {
      const rid = requestId(request.headers);
      try {
        assertRequest(request, options.maxBodyBytes);
        const response = defaultNoStore(
          await (handler as PublicHandler<P>)(request, routeContext),
        );
        applyRowVersionEtag(response, request.method);
        response.headers.set("X-Request-Id", rid);
        stampApiVersion(response);
        return response;
      } catch (error) {
        const response = handleAndReturnError(error, new Headers(), {
          method: request.method,
          url: request.nextUrl.pathname,
          requestId: rid,
        });
        stampApiVersion(response);
        return privateResponse(response);
      }
    };
    return publicHandler;
  }

  return async (
    request: NextRequest,
    routeContext?: { params?: Promise<P> | undefined },
  ) => {
    let org: OrganizationContext | undefined;
    let user: UserSessionContext | undefined;
    let rateHeaders: Record<string, string> = {};
    const rid = requestId(request.headers);
    const respond = async (response: NextResponse) => {
      response.headers.set("X-Request-Id", rid);
      applyRowVersionEtag(response, request.method);
      stampApiVersion(response);
      for (const [name, value] of Object.entries(rateHeaders)) {
        response.headers.set(name, value);
      }
      return privateResponse(response);
    };

    try {
      const params = (await routeContext?.params) ?? ({} as P);
      const rateLimit = resolveRateLimit(options, request);

      assertRequest(request, options.maxBodyBytes);

      if (options.scope === "user") {
        const userCtx = await userFromRequest(request);
        user = userCtx;
        if (rateLimit) {
          rateHeaders = await enforceSessionRateLimit(
            rateLimit,
            undefined,
            userCtx,
          );
        }
        const runUser = () =>
          (handler as AuthHandler<UserSessionContext, P>)(
            request,
            userCtx,
            params,
          );
        return respond(
          await executeWithIdempotency(
            `user:${userCtx.userId}`,
            request,
            {
              requireIdempotencyKey: options.requireIdempotencyKey,
              processingTtlSeconds: options.processingTtlSeconds,
            },
            runUser,
          ),
        );
      }

      const orgResult = await orgFromRequest(request);
      if (!orgResult.ok) {
        return respond(orgResult.response);
      }
      org = orgResult.context;
      // Writes resolve authoritative role; account security has its own step-up.
      assertRole(org, options, request);

      // Server-side lapsed-org gate: billing endpoints and the org-identity
      // read stay reachable so the owner can resolve payment.
      const pathname = request.nextUrl.pathname;
      const billingExempt =
        pathname === "/api/billing" ||
        pathname.startsWith("/api/billing/") ||
        (pathname === "/api/organization" &&
          request.method.toUpperCase() === "GET");
      if (!billingExempt) {
        await assertOrgAccessAllowed(org.organizationId);
      }

      if (rateLimit) {
        rateHeaders = await enforceSessionRateLimit(rateLimit, org, undefined);
      }

      let ctx: OrganizationContext | RoomAccessContext | DocumentAccessContext =
        org;

      if (options.scope === "room") {
        ctx = {
          ...org,
          dataroom: await resolveDataroomForAccess(
            org,
            routeParam(params, "id"),
          ),
        };
      } else if (options.scope === "document") {
        const trashedPreview =
          options.allowTrashedDocument === true &&
          request.nextUrl.searchParams.get("trashed") === "1";
        ctx = {
          ...org,
          document: trashedPreview
            ? await resolveTrashedDoc(org, routeParam(params, "documentId"))
            : await resolveDocumentForAccess(
                org,
                routeParam(params, "documentId"),
              ),
        };
      }

      const run = () =>
        (handler as AuthHandler<OrganizationContext, P>)(request, ctx, params);

      return respond(
        await executeWithIdempotency(
          `org:${org.organizationId}:actor:${org.userId}`,
          request,
          {
            requireIdempotencyKey: options.requireIdempotencyKey,
            processingTtlSeconds: options.processingTtlSeconds,
          },
          run,
        ),
      );
    } catch (error) {
      return respond(
        handleAndReturnError(error, new Headers(), {
          organizationId: org?.organizationId,
          userId: org?.userId ?? user?.userId,
          method: request.method,
          url: request.nextUrl.pathname,
          requestId: rid,
        }),
      );
    }
  };
}
