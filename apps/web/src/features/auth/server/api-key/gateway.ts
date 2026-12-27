import "server-only";

import { after, NextResponse, type NextRequest } from "next/server";

import { db, eq } from "@hvelv/db";
import { ApiKey } from "@hvelv/db/schema";
import { HVELV_API_VERSION } from "@hvelv/shared/application";
import {
  asDataroomId,
  asLinkId,
  asOrganizationId,
  asSessionId,
  asUserId,
} from "@hvelv/shared/lib/ids";

import { toScopeIdSet } from "@/features/auth/server/api-key/actor";
import {
  getBearerActorMemo,
  readApiKeyEpoch,
  setBearerActorMemo,
  type BearerActorMemoEntry,
} from "@/features/auth/server/api-key/actorCache";
import { resolveBearerAuthority } from "@/features/auth/server/api-key/bearerResolve";
import { isIpAllowed } from "@/features/auth/server/api-key/ipAllowlist";
import {
  hashSecret,
  hashSecretCandidates,
  parseBearer,
} from "@/features/auth/server/api-key/keys";
import {
  assertEndpointRole,
  type EndpointKey,
} from "@/features/auth/server/api-key/permissions/endpointRoles";
import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { checkPendingInvitation } from "@/features/auth/server/invitations/checkPendingInvitation";
import { rejectCrossSiteRequest } from "@/features/auth/server/session/cookies/csrfProtection";
import {
  cookieStoreFromHeader,
  hasSessionCookie,
} from "@/features/auth/server/session/cookies/sessionCookie";
import { getSessionByHeaders } from "@/features/auth/server/session/core/getSessionByHeaders";
import {
  orgRequiresTwoFactor,
  userTwoFactorEnabledDb,
} from "@/features/auth/server/session/gateway";
import { resolveMembership } from "@/features/auth/server/session/gateway/resolveOrgMembership";
import { appDigest } from "@/features/auth/server/utils/signing";
import { effectiveKeyRole } from "@/features/auth/shared/roles";
import { assertOrgAccessAllowed } from "@/features/billing/server";
// Org is authoritative from the key (Bearer) or the membership (session);
// v1 never trusts `?organizationId=` / `?slug=` values beyond membership resolution.

import { assertDeclaredBodySize, MAX_JSON_BYTES } from "@/lib/api/bodyLimit";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { ROW_VERSION_HEADER } from "@/lib/api/etagSnapshot";
import { executeWithIdempotency } from "@/lib/api/idempotency";
import {
  enforceRateLimit,
  limitForIp,
  rateLimitSubject,
} from "@/lib/api/rateLimit";
import type { RouteParams } from "@/lib/api/routeParams";
import {
  BEARER_TRANSPORT,
  isInternalApiPath,
  SESSION_TRANSPORT,
  TRANSPORT_HEADER,
} from "@/lib/api/transport";
import { privateResponse, requestId } from "@/lib/api/utils";
import { checkApiVersion } from "@/lib/api/versionHeaders";
import { isProduction } from "@/lib/env/envAccessors";
import { singleflight } from "@/lib/utils/async/singleflight";
import { getIPFromRequest } from "@/lib/utils/getIp";

export type GatewayOptions = {
  /** Route-registry key; required role derives from ENDPOINT_ROLES. */
  endpoint: EndpointKey;
  bucket?: string | undefined;
  limit?: number | undefined;
  windowSeconds?: number | undefined;
  requireIdempotencyKey?: boolean | undefined;
  /** Raise above the 60s default when S3 puts outlast the claim, else a
   * same-key retry mints a duplicate document/version. */
  processingTtlSeconds?: number | undefined;
  /** For results holding short-lived credentials (e.g. presigned upload URLs). */
  resultTtlSeconds?: number | undefined;
  maxBodyBytes?: number | undefined;
  /** Session transport only: skip the endpoint permission for ?space=personal
   *  (handlers still enforce ownership). */
  personalExempt?: boolean | undefined;
  /** GET-only: session cookie without transport header for browser loads. */
  allowSessionCookie?: boolean | undefined;
};

type GatewayHandler<P extends RouteParams> = (
  request: NextRequest,
  context: ApiKeyContext,
  params: P,
) => Promise<NextResponse>;

/** `lastUsedAt` write throttle (~1/hour/key), deferred with `after()`. */
const LAST_USED_TTL_MS = 3_600_000;

/** Header declares the transport (default bearer); /api/internal requires session. */
function transportFor(
  request: NextRequest,
  gate: GatewayOptions,
): "bearer" | "session" {
  const pathname = request.nextUrl.pathname;
  const internal = isInternalApiPath(pathname);
  const declared = request.headers.get(TRANSPORT_HEADER)?.trim().toLowerCase();

  if (!declared) {
    if (internal) {
      throw new ApiError({
        code: "unauthorized",
        message: "Authentication required",
      });
    }
    if (
      gate.allowSessionCookie === true &&
      READ_METHODS.has(request.method.toUpperCase()) &&
      !request.headers.has("authorization") &&
      hasSessionCookie(cookieStoreFromHeader(request.headers.get("cookie")))
    ) {
      return SESSION_TRANSPORT;
    }
    return BEARER_TRANSPORT;
  }
  if (declared !== SESSION_TRANSPORT && declared !== BEARER_TRANSPORT) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid transport declaration",
    });
  }
  if (internal && declared !== SESSION_TRANSPORT) {
    throw new ApiError({
      code: "unauthorized",
      message: "Authentication required",
    });
  }
  return declared;
}
const API_KEY_RATE_LIMIT = 100;
const API_KEY_RATE_WINDOW_SEC = 60;
/** Key-wide ceiling: buckets alone let a key multiply its rate by spreading load. */
const API_KEY_TOTAL_LIMIT = 600;
/** Session-transport ceiling per user (dashboard traffic). */
const SESSION_RATE_LIMIT = 600;

/** The budget the client will exhaust first is the one worth reporting. */
function tighter(
  a: Record<string, string>,
  b: Record<string, string>,
): Record<string, string> {
  const left = (headers: Record<string, string>) =>
    Number(headers["X-RateLimit-Remaining"] ?? Infinity);
  return left(b) < left(a) ? b : a;
}

const API_KEY_PRE_AUTH_LIMIT = 3000;
const API_KEY_PRE_AUTH_WINDOW_SEC = 60;
const PRE_AUTH_UNKNOWN_LIMIT = 20000;
const API_KEY_AUTH_FAILURE_LIMIT = 60;
const API_KEY_FAILURE_WINDOW_SEC = 60;

function authFailureBudget(ip: string | null) {
  return {
    namespace: "public" as const,
    identifier: rateLimitSubject(ip),
    bucket: "v1-auth",
    limit: limitForIp({
      ip,
      limit: API_KEY_AUTH_FAILURE_LIMIT,
      unknownLimit: API_KEY_AUTH_FAILURE_LIMIT,
    }),
    windowSeconds: API_KEY_FAILURE_WINDOW_SEC,
    failClosed: true,
  };
}

// Only unknown/missing keys count as guessing; real keys keep their IP budget.
const AUTH_FAILURE_CODES = new Set(["unauthorized"]);

const READ_METHODS = new Set(["GET", "HEAD"]);

export function withGateway<P extends RouteParams = RouteParams>(
  handler: GatewayHandler<P>,
  gate: GatewayOptions,
): (
  request: NextRequest,
  routeContext?: { params?: Promise<P> | undefined },
) => Promise<NextResponse> {
  return async (request, routeContext) => {
    let context: ApiKeyContext | undefined;
    let rateHeaders: Record<string, string> = {};
    let bearerAttempt = false;
    const rid = requestId(request.headers);
    const correlate = (response: NextResponse) => {
      response.headers.set("X-Request-Id", rid);
      response.headers.set("Hvelv-Version", HVELV_API_VERSION);
      return response;
    };
    try {
      const params = (await routeContext?.params) ?? ({} as P);
      // Version gate: unknown `Hvelv-Version` values are refused up front, before auth spends a query.
      checkApiVersion(request);
      // Header-only, so an oversized upload is refused before auth costs a query.
      assertDeclaredBodySize(request, gate.maxBodyBytes ?? MAX_JSON_BYTES);

      const secret = parseBearer(request.headers);
      const transport = transportFor(request, gate);
      const wantsSession = transport === SESSION_TRANSPORT;
      bearerAttempt = !wantsSession;
      // Reject credential/transport mismatches (no cookie fallthrough).
      if (request.headers.has("authorization") && (wantsSession || !secret)) {
        throw new ApiError({
          code: "unauthorized",
          message: "Authentication required",
        });
      }
      let keyContext: ApiKeyContext;
      let idempotencyScope: string;
      let keyRow: typeof ApiKey.$inferSelect | null = null;

      if (wantsSession) {
        rejectCrossSiteRequest(request);
        await enforceRateLimit({
          namespace: "internal",
          identifier: rateLimitSubject(getIPFromRequest(request)),
          bucket: "v1-auth-pre",
          limit: limitForIp({
            ip: getIPFromRequest(request),
            limit: API_KEY_PRE_AUTH_LIMIT,
            unknownLimit: PRE_AUTH_UNKNOWN_LIMIT,
          }),
          windowSeconds: API_KEY_PRE_AUTH_WINDOW_SEC,
          failClosed: true,
        });
        const session = await getSessionByHeaders(request.headers, {
          method: request.method,
        });
        if (!session) {
          throw new ApiError({
            code: "unauthorized",
            message: "Authentication required",
          });
        }
        const isRead = READ_METHODS.has(request.method.toUpperCase());
        const resolved = await resolveMembership({
          userId: asUserId(session.user.id),
          // Raw value: resolveMembership parses and 400s on garbage
          // instead of the gateway silently falling back to slug/active.
          organizationId:
            request.nextUrl.searchParams.get("organizationId") ?? undefined,
          slug: request.nextUrl.searchParams.get("slug")?.trim() || undefined,
          fallbackOrganizationId: session.session.activeOrganizationId
            ? asOrganizationId(session.session.activeOrganizationId)
            : null,
          useFallback: isRead,
          authoritative: !isRead,
        });
        if (resolved.status !== "ok") {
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
          // Parity with the session gateway: invited non-members get the
          // pending-invitation response, not a bare 404.
          const invitation = await checkPendingInvitation({
            userEmail: session.user.email,
            ...(resolved.status === "forbidden"
              ? { organizationId: resolved.organizationId }
              : {
                  slug:
                    request.nextUrl.searchParams.get("slug")?.trim() ||
                    undefined,
                }),
          });
          if (invitation) return correlate(privateResponse(invitation));
          throw new ApiError({ code: "not_found", message: "Not found" });
        }
        const { membership } = resolved;
        // Org 2FA mandate binds human sessions (session transport here);
        // Bearer keys are service credentials and skip it by design.
        if (
          orgRequiresTwoFactor(membership.organization.metadata) &&
          !(await userTwoFactorEnabledDb(session.user.id))
        ) {
          throw new ApiError({
            code: "two_factor_required",
            message:
              "Two-factor authentication is required for this organization. Enable it in your account security settings.",
          });
        }
        const role = membership.role;
        const personalSkip =
          gate.personalExempt === true &&
          request.nextUrl.searchParams.get("space") === "personal";
        if (!personalSkip) {
          assertEndpointRole(
            role,
            gate.endpoint,
            "Insufficient organization permissions",
          );
        }
        keyContext = {
          type: "apiKey",
          userId: asUserId(session.user.id),
          userEmail: session.user.email,
          sessionId: asSessionId(session.session.id),
          sessionCreatedAt: session.session.createdAt,
          organizationId: membership.organizationId,
          organization: membership.organization,
          role,
          transport: "session",
          dataroomIds: null,
          linkIds: null,
          dataroomIdSet: null,
          linkIdSet: null,
        };
        idempotencyScope = `session:${membership.organizationId}:${session.user.id}:${role}`;
      } else {
        if (!secret) {
          throw new ApiError({
            code: "unauthorized",
            message: "Authentication required",
          });
        }
        // Bill the IP before parsing the token, or header-less floods skip the budget.
        const clientIp = getIPFromRequest(request);
        const [preAuthHeaders] = await Promise.all([
          enforceRateLimit({
            namespace: "public",
            identifier: rateLimitSubject(clientIp),
            bucket: "v1-auth-pre",
            limit: limitForIp({
              ip: clientIp,
              limit: API_KEY_PRE_AUTH_LIMIT,
              unknownLimit: PRE_AUTH_UNKNOWN_LIMIT,
            }),
            windowSeconds: API_KEY_PRE_AUTH_WINDOW_SEC,
            failClosed: true,
          }),
          // Over the auth-failure budget: refuse before the lookup (counted in catch).
          enforceRateLimit({ ...authFailureBudget(clientIp), peek: true }),
        ]);
        rateHeaders = preAuthHeaders;
        // Redis revocation epoch is still validated, so revoke/rotate lands on every instance at once.
        const secretHash = hashSecret(secret);
        const secretHashCandidates = hashSecretCandidates(secret);
        const memoEntry = getBearerActorMemo(secretHash);
        let resolved:
          | (Omit<BearerActorMemoEntry, "at" | "epoch"> & {
              epochAtResolve?: number | null | undefined;
            })
          | null = memoEntry;
        if (memoEntry) {
          const epoch = await readApiKeyEpoch(memoEntry.keyId);
          // Unknown epoch (Redis down): re-resolve from DB in prod instead
          // of trusting the memo; dev keeps the memo so local work continues.
          if (epoch === null ? isProduction() : epoch !== memoEntry.epoch) {
            resolved = null;
          }
        }
        if (!resolved) {
          resolved = await singleflight(`apikey-actor:${secretHash}`, () =>
            resolveBearerAuthority(db, { secretHash, secretHashCandidates }),
          );
          const epochAfter = await readApiKeyEpoch(resolved.keyId, {
            fresh: true,
          });
          if (epochAfter === resolved.epochAtResolve) {
            const { epochAtResolve: _epochAtResolve, ...memoData } = resolved;
            setBearerActorMemo(secretHash, {
              ...memoData,
              epoch: epochAfter ?? 0,
            });
          }
        }
        const row = resolved.row;
        keyRow = row;
        // Per-request checks (never memoized): expiry + IP allowlist.
        if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
          throw new ApiError({
            code: "key_expired",
            message: "API key has expired",
          });
        }
        if (
          row.ipAllowlist?.length &&
          !isIpAllowed(row.ipAllowlist, clientIp)
        ) {
          throw new ApiError({
            code: "forbidden",
            message: "Request IP is not allowlisted for this key",
          });
        }
        const role = effectiveKeyRole(
          row.owner === "organization",
          resolved.creatorRole,
        );
        if (!role) {
          throw new ApiError({
            code: "unauthorized",
            message: "Invalid API key",
          });
        }
        assertEndpointRole(
          role,
          gate.endpoint,
          "This API key's role cannot perform this operation",
        );
        // Lists stay for SQL boundaries; sets are built once for O(1) checks.
        const dataroomIds = row.dataroomIds?.map(asDataroomId) ?? null;
        const linkIds = row.linkIds?.map(asLinkId) ?? null;
        keyContext = {
          type: "apiKey",
          userId: asUserId(row.actorUserId),
          userEmail: resolved.userEmail,
          sessionId: asSessionId(`apikey:${row.id}`),
          organizationId: asOrganizationId(row.organizationId),
          organization: {
            ...resolved.organization,
            id: asOrganizationId(resolved.organization.id),
          },
          role,
          apiKeyId: row.id,
          transport: "bearer",
          dataroomIds,
          linkIds,
          dataroomIdSet: toScopeIdSet(dataroomIds),
          linkIdSet: toScopeIdSet(linkIds),
        };
        idempotencyScope = `apikey:${row.id}:${appDigest(
          "apikey-role:v1",
          JSON.stringify({
            role,
            dataroomIds: row.dataroomIds ? [...row.dataroomIds].sort() : null,
            linkIds: row.linkIds ? [...row.linkIds].sort() : null,
            owner: row.owner,
            actorUserId: row.actorUserId,
          }),
        )}`;
      }

      context = keyContext;

      // Lapsed orgs are locked for keys too; session transport keeps the
      // exemption so owners can still reach billing/org resolution.
      const billingExempt =
        wantsSession &&
        request.method.toUpperCase() === "GET" &&
        request.nextUrl.pathname === "/api/v1/organizations/current";
      if (!billingExempt) {
        await assertOrgAccessAllowed(keyContext.organizationId);
      }

      // No separate replay peek: executeWithIdempotency peek-or-claims atomically.
      if (wantsSession) {
        // Parity with session-gateway budgets: analytics reads and exports
        // keep their tighter budgets instead of the generic session ceiling.
        const isRead = READ_METHODS.has(request.method.toUpperCase());
        const sessionBudget =
          gate.bucket === "analytics" && isRead
            ? { bucket: "session:analytics:read", limit: 60 }
            : gate.bucket === "exports"
              ? { bucket: "exports", limit: 30 }
              : { bucket: "v1-session", limit: SESSION_RATE_LIMIT };
        rateHeaders = await enforceRateLimit({
          namespace: "internal",
          identifier: `org:${keyContext.organizationId}:user:${keyContext.userId}`,
          bucket: sessionBudget.bucket,
          limit: sessionBudget.limit,
          windowSeconds: API_KEY_RATE_WINDOW_SEC,
          failClosed: true,
        });
      } else if (keyRow) {
        const [total, bucket] = await Promise.all([
          enforceRateLimit({
            namespace: "apikey",
            identifier: keyRow.id,
            bucket: "all",
            limit: API_KEY_TOTAL_LIMIT,
            windowSeconds: API_KEY_RATE_WINDOW_SEC,
            failClosed: true,
          }),
          enforceRateLimit({
            namespace: "apikey",
            identifier: keyRow.id,
            bucket: gate.bucket ?? "default",
            limit: gate.limit ?? API_KEY_RATE_LIMIT,
            windowSeconds: API_KEY_RATE_WINDOW_SEC,
            failClosed: true,
          }),
        ]);
        rateHeaders = tighter(total, bucket);
      }

      const run = () => handler(request, keyContext, params);
      const handled = privateResponse(
        await executeWithIdempotency(
          idempotencyScope,
          request,
          {
            requireIdempotencyKey: gate.requireIdempotencyKey,
            processingTtlSeconds: gate.processingTtlSeconds,
            resultTtlSeconds: gate.resultTtlSeconds,
          },
          run,
        ),
      );
      // RowVersion is a plain ETag for If-Match; opted-in catalogs may 304.
      const response = handled;
      const rowVersion = response.headers.get(ROW_VERSION_HEADER);
      response.headers.delete(ROW_VERSION_HEADER);
      if (
        rowVersion !== null &&
        (request.method === "GET" || request.method === "HEAD") &&
        response.status === 200 &&
        !response.headers.has("ETag")
      ) {
        response.headers.set("ETag", `"${rowVersion}"`);
      }
      for (const [key, value] of Object.entries(rateHeaders)) {
        response.headers.set(key, value);
      }
      // Usage is tracked via throttled `lastUsedAt`, not per-request rows.
      if (
        keyRow &&
        (!keyRow.lastUsedAt ||
          Date.now() - keyRow.lastUsedAt.getTime() > LAST_USED_TTL_MS)
      ) {
        const writeLastUsed = () =>
          db
            .update(ApiKey)
            .set({ lastUsedAt: new Date() })
            .where(eq(ApiKey.id, keyRow.id))
            .catch(() => {});
        // Keep the write off the response path; `after` survives the response
        // on serverless. Outside a request scope (jobs) await instead.
        try {
          after(writeLastUsed);
        } catch {
          await writeLastUsed();
        }
      }

      return correlate(response);
    } catch (error) {
      const errHeaders = new Headers();
      for (const [key, value] of Object.entries(rateHeaders)) {
        errHeaders.set(key, value);
      }
      // Only bearer failures charge the public key-guessing budget.
      if (
        bearerAttempt &&
        error instanceof ApiError &&
        AUTH_FAILURE_CODES.has(error.code)
      ) {
        try {
          await enforceRateLimit(authFailureBudget(getIPFromRequest(request)));
        } catch (rateError) {
          return correlate(
            privateResponse(
              handleAndReturnError(rateError, errHeaders, {
                method: request.method,
                url: request.nextUrl.pathname,
                requestId: rid,
              }),
            ),
          );
        }
      }
      return correlate(
        privateResponse(
          handleAndReturnError(error, errHeaders, {
            organizationId: context?.organizationId,
            userId: context?.userId,
            method: request.method,
            url: request.nextUrl.pathname,
            requestId: rid,
          }),
        ),
      );
    }
  };
}
