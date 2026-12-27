import "server-only";

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { pathEndsWith } from "@/features/auth/shared/utils/authUtils.ts";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { getIPFromHeaders } from "@/lib/utils/getIp.ts";

type AccountBudget = {
  /** Tight per-(account, IP) budget: the usual credential/mail limits. */
  bucket: string;
  limit: number;
  windowSeconds: number;
  /** Loose account-wide ceiling: stops a distributed lockout of the victim. */
  ceilingBucket: string;
  ceilingLimit: number;
};

const WINDOW_SECONDS = 15 * 60;

const CREDENTIAL: AccountBudget = {
  bucket: "auth-account-credential",
  limit: 20,
  windowSeconds: WINDOW_SECONDS,
  ceilingBucket: "auth-account-credential-total",
  ceilingLimit: 100,
};

/** Every endpoint that mails the named address shares one budget. */
const MAIL: AccountBudget = {
  bucket: "auth-account-mail",
  limit: 5,
  windowSeconds: WINDOW_SECONDS,
  ceilingBucket: "auth-account-mail-total",
  ceilingLimit: 30,
};

const ROUTES: ReadonlyArray<readonly [path: string, budget: AccountBudget]> = [
  ["/sign-in/email", CREDENTIAL],
  ["/sign-in/email-otp", CREDENTIAL],
  ["/sign-up/email", MAIL],
  ["/send-verification-email", MAIL],
  ["/request-password-reset", MAIL],
  ["/email-otp/send-verification-otp", MAIL],
  // Mails the named address directly; keyed on the recipient, not the caller.
  ["/change-email", MAIL],
];

function budgetFor(path: string | undefined): AccountBudget | null {
  return ROUTES.find(([route]) => pathEndsWith(path, route))?.[1] ?? null;
}

/** Same key whether or not the account exists, so the limit is no oracle. */
function accountKey(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  return normalized ? `account:${normalized}` : null;
}

/** Per-IP bucket for one account: four IPs get four independent budgets. */
function accountIpKey(email: unknown, ip: string | null): string | null {
  const account = accountKey(email);
  if (!account) return null;
  return ip?.trim() ? `${account}:ip:${ip.trim()}` : `${account}:ip:unknown`;
}

/** Two budgets per attempt: tight per IP, loose account-wide; fails closed. */
export function accountRateLimit(): BetterAuthPlugin {
  return {
    id: "hvelv-account-rate-limit",
    hooks: {
      before: [
        {
          matcher: (ctx) => budgetFor(ctx.path) !== null,
          handler: createAuthMiddleware(async (ctx) => {
            const budget = budgetFor(ctx.path);
            const body = ctx.body as
              { email?: unknown; newEmail?: unknown } | undefined;
            const email = body?.email ?? body?.newEmail;
            const account = accountKey(email);
            const requestHeaders =
              ctx.request?.headers ??
              (ctx.headers instanceof Headers ? ctx.headers : new Headers());
            const ip = getIPFromHeaders(requestHeaders);
            const identifier = accountIpKey(email, ip);
            if (!budget || !account || !identifier) return;
            // Without a trusted proxy header all clients are "unknown": use the account ceiling,
            // not the tight per-IP budget.
            const perIpLimit = ip ? budget.limit : budget.ceilingLimit;
            try {
              await Promise.all([
                enforceRateLimit({
                  namespace: "public",
                  identifier,
                  bucket: budget.bucket,
                  limit: perIpLimit,
                  windowSeconds: budget.windowSeconds,
                  failClosed: true,
                }),
                enforceRateLimit({
                  namespace: "public",
                  identifier: account,
                  bucket: budget.ceilingBucket,
                  limit: budget.ceilingLimit,
                  windowSeconds: budget.windowSeconds,
                  failClosed: true,
                }),
              ]);
            } catch (error) {
              if (!(error instanceof ApiError)) throw error;
              const limited = error.code === "rate_limit_exceeded";
              throw new APIError(
                limited ? "TOO_MANY_REQUESTS" : "SERVICE_UNAVAILABLE",
                {
                  message: error.message,
                  code: limited ? "TOO_MANY_REQUESTS" : "SERVICE_UNAVAILABLE",
                },
                error.headers,
              );
            }
          }),
        },
      ],
    },
  };
}
