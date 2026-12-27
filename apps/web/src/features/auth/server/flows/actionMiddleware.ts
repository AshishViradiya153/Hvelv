import "server-only";

import { cookies, headers } from "next/headers";
import { ZodError, type ZodType } from "zod";

import { type MemberRole } from "@hvelv/db";
import {
  parseOrganizationId,
  type MemberId,
  type OrganizationId,
  type SessionId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  ACTION_IDEMPOTENCY_TTL,
  ACTION_PROCESSING_TTL,
  actionClaim,
  actionFingerprint,
  actionIdempotencyKey,
  actionParamsHash,
  isActionClaim,
  isStoredActionOutcome,
  startClaimHeartbeat,
  waitForActionClaim,
  type StoredActionOutcome,
} from "@/features/auth/server/flows/actionIdempotency";
import { hasSessionCookie } from "@/features/auth/server/session/cookies/sessionCookie";
import {
  orgRequiresTwoFactor,
  resolvePrincipal,
  userTwoFactorEnabledDb,
} from "@/features/auth/server/session/gateway";
import {
  resolveMembership,
  type OrgMembership,
} from "@/features/auth/server/session/gateway/resolveOrgMembership";
import { isTrustedRequestOrigin } from "@/features/auth/server/session/origins";
import { roleDenial } from "@/features/auth/shared/roles";
import { isOrgAccessDenied } from "@/features/billing/server";
import {
  NodeNameConflictError,
  NodePlacementError,
} from "@/features/content/server";
import type { Organization } from "@/lib/api/context";
import { ApiError, apiErrorStatus } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { withoutSecrets } from "@/lib/api/withoutSecrets";
import {
  isForeignKeyViolation,
  isInvalidUuidInput,
  isUndefinedColumn,
  isUniqueViolation,
  PG_DEADLOCK_DETECTED,
  PG_SERIALIZATION_FAILURE,
  pgDriverMeta,
} from "@/lib/db/pgDriverError";
import { isProduction } from "@/lib/env/envAccessors";
import { idempotencyKeyOrNull } from "@/lib/idempotency/validateKey";
import { redis } from "@/lib/redis";
import { deleteIfOwner, setIfOwner } from "@/lib/redisScripts";
import { firstZodMessage } from "@/lib/validation/zodUserErrors";

export { isFreshSession } from "@/features/auth/server/session/gateway";

export type ActionOutcome<T = unknown> =
  | {
      success: true;
      data: T;
      error?: undefined;
      code?: string | undefined;
      warning?: string | undefined;
    }
  | {
      success: false;
      data?: undefined;
      error: string;
      code?: string | undefined;
      warning?: string | undefined;
    };

interface OrganizationMember {
  id: MemberId;
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
  organization: {
    id: OrganizationId;
    name: string;
    slug: string;
  };
}

export interface ActionContext {
  user: {
    id: UserId;
    name: string;
    email: string;
  };
  session: {
    id: SessionId;
    activeOrganizationId: OrganizationId | null;
    /** Session creation time — step-up (freshness) checks anchor here. */
    createdAt: Date;
  };
  organizationMember?: OrganizationMember | undefined;
  role?: "owner" | "admin" | "member" | undefined;
  organization?: Organization | undefined;
}

export type WithActionHandler<
  TParams extends object = Record<string, unknown>,
  TResult = unknown,
  TContext extends ActionContext = ActionContext,
> = (context: TContext, params: TParams) => Promise<ActionOutcome<TResult>>;

/** Mutations are human-paced; 2/s per user leaves room for autosave bursts. */
const DEFAULT_ACTION_RATE_LIMIT = {
  bucket: "action:default",
  limit: 120,
  windowSeconds: 60,
} as const;

/** Org-wrapped handler: membership is resolved, so `organization` is present. */
export interface OrgActionContext extends ActionContext {
  organizationMember: NonNullable<ActionContext["organizationMember"]>;
  organization: NonNullable<ActionContext["organization"]>;
  role: "owner" | "admin" | "member";
}

export interface WithActionOptions<TParams = Record<string, unknown>> {
  requireOrganization?: boolean | undefined;
  minRole?: "owner" | "admin" | "member" | undefined;
  /** Skip minRole for `space: "personal"`; handlers enforce ownership. */
  personalExempt?: boolean | undefined;
  ownerOnly?: boolean | undefined;
  /** Skip the lapsed-org billing gate (billing recovery + org delete/update). */
  allowLapsedOrg?: boolean | undefined;
  organizationIdParam?: string | undefined;
  resolveOrgFromSession?: boolean | undefined;
  schema?: ZodType<TParams> | undefined;
  actionId?: string | undefined;
  /** Override the default per-user mutation budget; false opts out. */
  rateLimit?:
    | false
    | { bucket?: string; limit: number; windowSeconds: number }
    | undefined;
}

function orgIdFromParams(
  params: object,
  organizationIdParam?: string,
): OrganizationId | null {
  const record = params as Record<string, unknown>;
  if (organizationIdParam) {
    const scoped = record[organizationIdParam];
    if (typeof scoped === "string") {
      const parsed = parseOrganizationId(scoped);
      if (parsed) return parsed;
    }
  }

  const fallback = record["organizationId"];
  if (typeof fallback === "string") {
    return parseOrganizationId(fallback);
  }

  return null;
}

function attachMembership(
  context: ActionContext,
  membership: OrgMembership,
): NonNullable<ActionContext["role"]> {
  const org = membership.organization;
  context.role = membership.role;
  context.organizationMember = {
    id: membership.memberId,
    organizationId: membership.organizationId,
    userId: membership.userId,
    role: membership.role,
    organization: {
      id: org.id,
      name: org.name,
      slug: org.slug,
    },
  };
  context.organization = {
    id: org.id,
    name: org.name,
    slug: org.slug,
    metadata: org.metadata,
    timezone: org.timezone,
  };
  return context.role;
}

/** The non-production fail-open below warns once, not per action. */
let warnedMissingRedisForIdempotency = false;

function warnMissingRedisOnce(): void {
  if (warnedMissingRedisForIdempotency) return;
  warnedMissingRedisForIdempotency = true;
  console.warn(
    "[action-idempotency] Redis is not configured; running actions without idempotency dedupe. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable it.",
  );
}

/** Replay only for the same input; a hash mismatch means key reuse. */
async function readActionReplay(
  redisKey: string,
  paramsHash: string,
): Promise<ActionOutcome | null> {
  if (!redis) return null;
  const raw = await redis.get<unknown>(redisKey);
  if (raw === null || raw === undefined || isActionClaim(raw)) return null;
  if (!isStoredActionOutcome(raw)) return null;
  if (raw.paramsHash !== paramsHash) {
    throw new ApiError({
      code: "idempotency_key_reuse",
      message:
        "Idempotency key was already used with different input. Use a unique key per distinct request.",
    });
  }
  if (raw.redacted) {
    throw new ApiError({
      code: "idempotency_key_reuse",
      message:
        "This action was already completed but returned a one-time secret. Use a new key to retry.",
    });
  }
  // A prior release stored a double-wrapped envelope; unwrap it so those
  // keys (short TTL) still replay as the action outcome.
  if (isStoredActionOutcome(raw.result)) {
    return raw.result.result as ActionOutcome;
  }
  return raw.result as ActionOutcome;
}

/** Store the outcome only while we still hold the claim (mirrors the HTTP path). */
async function storeActionOutcome(
  redisKey: string,
  claim: string,
  paramsHash: string,
  result: ActionOutcome,
): Promise<void> {
  if (!redis) return;
  // Never store secrets in the replay copy.
  const scrubbed = withoutSecrets(result.data);
  // A one-time secret cannot be replayed; store a marker so a same-key retry
  // gets a typed error instead of re-executing the side effect.
  const stored: StoredActionOutcome = scrubbed.redacted
    ? { paramsHash, result: null, redacted: true }
    : { paramsHash, result };
  await setIfOwner(
    redis,
    redisKey,
    claim,
    JSON.stringify(stored),
    ACTION_IDEMPOTENCY_TTL,
  );
}

/** Releases a claim, but only the one this request took. */
async function releaseActionClaim(
  redisKey: string,
  claim: string,
): Promise<void> {
  if (!redis) return;
  try {
    await deleteIfOwner(redis, redisKey, claim);
  } catch {
    // The claim expires on its own.
  }
}

function zodError(error: ZodError): ActionOutcome<never> {
  return {
    success: false,
    error: firstZodMessage(error, "Please check your input and try again."),
    code: "validation_error",
  };
}

function mapActionError(error: unknown): ActionOutcome<never> {
  if (error instanceof ApiError) {
    const status = apiErrorStatus(error);
    if (status >= 500) {
      // Same contract as REST: 5xx detail stays in the server log.
      console.error("Action middleware error:", error);
      return {
        success: false,
        error: "An unexpected error occurred. Please try again.",
        code: error.code,
      };
    }
    return { success: false, error: error.message, code: error.code };
  }
  console.error("Action middleware error:", error);

  if (error instanceof NodeNameConflictError) {
    return { success: false, error: error.message, code: "conflict" };
  }
  if (error instanceof NodePlacementError) {
    return { success: false, error: error.message, code: "bad_request" };
  }

  if (isInvalidUuidInput(error)) {
    return {
      success: false,
      error: "The requested item was not found.",
      code: "not_found",
    };
  }

  if (isUndefinedColumn(error)) {
    return {
      success: false,
      error: "Database schema mismatch. Please contact support.",
      code: "internal_error",
    };
  }
  if (isUniqueViolation(error)) {
    return {
      success: false,
      error: "A record with this information already exists.",
      code: "conflict",
    };
  }
  if (isForeignKeyViolation(error)) {
    return {
      success: false,
      error: "Invalid reference. The related record does not exist.",
      code: "bad_request",
    };
  }

  // REST parity: retryable lock races and the seat/access cap trigger.
  const pgCode = pgDriverMeta(error).code;
  if (pgCode === PG_DEADLOCK_DETECTED || pgCode === PG_SERIALIZATION_FAILURE) {
    return {
      success: false,
      error: "This change conflicted with a concurrent update. Please retry.",
      code: "conflict",
    };
  }
  if (pgCode === "P0001") {
    return {
      success: false,
      error: "Organization access is denied or seat limit reached.",
      code: "exceeded_limit",
    };
  }

  if (error instanceof ZodError) return zodError(error);

  // Caught here, so onRequestError never sees it.
  // No internal leak.
  return {
    success: false,
    error: "An unexpected error occurred. Please try again.",
    code: "internal_error",
  };
}

export function withActionAuth<
  TParams extends object = Record<string, unknown>,
  TResult = unknown,
  TContext extends ActionContext = ActionContext,
>(
  handler: WithActionHandler<TParams, TResult, TContext>,
  options?: WithActionOptions<TParams>,
): (params: TParams) => Promise<ActionOutcome<TResult>>;

export function withActionAuth<
  TParams extends object = Record<string, unknown>,
  TResult = unknown,
  TContext extends ActionContext = ActionContext,
>(
  handler: WithActionHandler<TParams, TResult, TContext>,
  options: WithActionOptions<TParams> = {},
): (params: TParams) => Promise<ActionOutcome<TResult>> {
  const fingerprint = actionFingerprint(handler, options.actionId);

  return async (params: TParams): Promise<ActionOutcome<TResult>> => {
    try {
      const cookieStore = await cookies();
      if (!hasSessionCookie(cookieStore)) {
        return {
          success: false,
          error: "Authentication required",
          code: "unauthorized",
        };
      }

      const h = await headers();
      if (!isTrustedRequestOrigin(h.get("origin"), h.get("referer"))) {
        return {
          success: false,
          error: "Invalid request origin",
          code: "forbidden",
        };
      }

      let principal: Awaited<ReturnType<typeof resolvePrincipal>>;
      try {
        // Server actions are mutating by definition; stay authoritative.
        principal = await resolvePrincipal(h, "POST");
      } catch (error) {
        if (error instanceof ApiError && error.code === "unauthorized") {
          return {
            success: false,
            error: "Authentication required",
            code: "unauthorized",
          };
        }
        throw error;
      }

      const context: ActionContext = {
        user: {
          id: principal.userId,
          name: principal.userName,
          email: principal.userEmail,
        },
        session: {
          id: principal.sessionId,
          activeOrganizationId: principal.activeOrganizationId,
          createdAt: principal.sessionCreatedAt,
        },
      };

      if (options.rateLimit !== false) {
        const budget = options.rateLimit ?? DEFAULT_ACTION_RATE_LIMIT;
        await enforceRateLimit({
          namespace: "internal",
          identifier: `user:${principal.userId}`,
          bucket: budget.bucket ?? DEFAULT_ACTION_RATE_LIMIT.bucket,
          limit: budget.limit,
          windowSeconds: budget.windowSeconds,
          // Abuse control, not a credential gate: a limiter outage must not
          // disable every mutation in the product.
          failClosed: false,
        });
      }

      const paramsOrgId = orgIdFromParams(params, options.organizationIdParam);

      const shouldResolveOrg =
        Boolean(options.requireOrganization) ||
        Boolean(options.resolveOrgFromSession) ||
        Boolean(paramsOrgId);

      if (shouldResolveOrg) {
        // Uncached, like every write: a removed or demoted member is refused at once.
        const resolved = await resolveMembership({
          userId: principal.userId,
          organizationId: paramsOrgId,
          fallbackOrganizationId: principal.activeOrganizationId,
          useFallback: Boolean(options.resolveOrgFromSession),
          authoritative: true,
        });

        if (resolved.status !== "ok") {
          return {
            success: false,
            error:
              resolved.status === "forbidden"
                ? "You don't have access to this organization"
                : "Organization ID is required",
            code: resolved.status === "forbidden" ? "forbidden" : "bad_request",
          };
        }

        const role = attachMembership(context, resolved.membership);
        // Parity with the REST gateways: org-mandated 2FA applies to
        // session server actions too (Bearer keys remain exempt by design).
        if (
          orgRequiresTwoFactor(resolved.membership.organization.metadata) &&
          !(await userTwoFactorEnabledDb(principal.userId))
        ) {
          return {
            success: false,
            error:
              "Two-factor authentication is required for this organization. Enable it in your account security settings.",
            code: "two_factor_required",
          };
        }
        const personalExempted =
          options.personalExempt === true &&
          (params as Record<string, unknown>)["space"] === "personal";
        const denied =
          roleDenial(role, {
            minRole: personalExempted ? undefined : options.minRole,
            ownerOnly: options.ownerOnly,
          }) !== null;
        if (denied) {
          return {
            success: false,
            error: "You don't have permission to perform this action.",
            code: "forbidden",
          };
        }
        // Server mirror of OrgAccessGate: lapsed orgs cannot mutate via
        // direct action calls either; recovery actions opt out explicitly.
        if (
          !options.allowLapsedOrg &&
          (await isOrgAccessDenied(resolved.membership.organizationId))
        ) {
          return {
            success: false,
            error: "Organization access is denied until billing is resolved.",
            code: "exceeded_limit",
          };
        }
      }

      const parsed = options.schema
        ? options.schema.safeParse(params)
        : ({ success: true, data: params } as const);
      if (!parsed.success) return zodError(parsed.error);
      const validated = parsed.data;

      const rawKey = (params as Record<string, unknown>)["idempotencyKey"];
      const idempotencyKey = idempotencyKeyOrNull(rawKey);
      if (rawKey != null && idempotencyKey === null) {
        // A present-but-malformed key is an error, not "no deduplication".
        return {
          success: false,
          code: "idempotency_key_invalid",
          error: "Invalid idempotency key",
        };
      }
      if (idempotencyKey) {
        if (!redis) {
          // Production fails closed; other envs run without dedupe rather
          // than blocking keyed actions on a missing local Redis.
          if (isProduction()) {
            return {
              success: false,
              error:
                "This action is temporarily unavailable. Please try again.",
              code: "service_unavailable",
            };
          }
          warnMissingRedisOnce();
          return await handler(context as TContext, validated);
        }
        const redisClient = redis;
        const paramsHash = actionParamsHash(validated);
        const redisKey = actionIdempotencyKey({
          userId: context.user.id,
          organizationId: context.organization?.id ?? null,
          fingerprint,
          key: idempotencyKey,
        });
        const replayRead = (): Promise<ActionOutcome<TResult> | null> =>
          readActionReplay(
            redisKey,
            paramsHash,
          ) as Promise<ActionOutcome<TResult> | null>;
        const cached = await replayRead();
        if (cached) return cached;

        let claim: string | null = actionClaim();
        const claimed = await redisClient.set(redisKey, claim, {
          nx: true,
          ex: ACTION_PROCESSING_TTL,
        });
        if (!claimed) {
          claim = null;
          const outcome = await waitForActionClaim<ActionOutcome<TResult>>({
            redis: redisClient,
            redisKey,
            readResult: replayRead,
          });
          if (outcome.kind === "replay") {
            return outcome.result;
          }
          if (outcome.kind === "conflict") {
            return {
              success: false,
              error:
                "This action is already being processed. Retry in a moment.",
              code: "idempotency_key_conflict",
            };
          }
          claim = outcome.claim;
        }

        const stopHeartbeat = startClaimHeartbeat(redisClient, redisKey, claim);
        try {
          const result = await handler(context as TContext, validated);
          // Only successful results are replayable.
          if (result.success) {
            try {
              await storeActionOutcome(redisKey, claim, paramsHash, result);
            } catch (error) {
              console.error("[action-idempotency] store_result failed", error);
            }
          } else {
            await releaseActionClaim(redisKey, claim);
          }
          return result;
        } catch (error) {
          await releaseActionClaim(redisKey, claim);
          throw error;
        } finally {
          stopHeartbeat();
        }
      }

      return await handler(context as TContext, validated);
    } catch (error) {
      return mapActionError(error);
    }
  };
}

export function withActionAuthAndOrg<
  TParams extends object = Record<string, unknown>,
  TResult = unknown,
>(
  handler: WithActionHandler<TParams, TResult, OrgActionContext>,
  options: Omit<
    WithActionOptions<TParams>,
    "requireOrganization" | "resolveOrgFromSession"
  > = {},
) {
  return withActionAuth(handler, {
    ...options,
    requireOrganization: true,
    resolveOrgFromSession: false,
  });
}
