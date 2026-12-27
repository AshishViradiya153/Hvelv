import "server-only";

import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { Resend } from "resend";

import { sanitizeEmailSubject } from "@hvelv/emails/lib/subject";
import { sleep } from "@hvelv/shared/lib/abort";

import { hashEmailAnchor } from "@/lib/emails/keys";
import { createTokenBucket } from "@/lib/emails/rateLimiter";
import { env } from "@/lib/env";

const FALLBACK_SENDER_NAME = "Hvelv";
const DEFAULT_SEND_TIMEOUT_MS = 30_000;
const PER_ATTEMPT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_ATTEMPTS = 5;
const MAX_IDEMPOTENCY_KEY_LENGTH = 256;
const BASE_RETRY_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 4_000;

/** Keeps a single worker below Resend's per-team request rate. */
const resendRateLimiter = createTokenBucket(8, 8);

const RETRYABLE_RESEND_ERRORS = new Set([
  "rate_limit_exceeded",
  "application_error",
  "internal_server_error",
  "concurrent_idempotent_requests",
]);

/** Named Resend failures that are permanent even when HTTP says 429/4xx. */
const DETERMINISTIC_RESEND_ERRORS = new Set([
  "validation_error",
  "invalid_idempotent_request",
  "invalid_idempotency_key",
  "invalid_from_address",
  "daily_quota_exceeded",
]);

type ResendErrorLike = {
  name?: string;
  message?: string;
  statusCode?: number | null;
};

type ResponseHeaders = Record<string, string> | null;

class ResendSendError extends Error {
  readonly resendName: string | null;
  readonly statusCode: number | null;
  readonly attempts: number;

  constructor(
    message: string,
    options: {
      resendName?: string | null;
      statusCode?: number | null;
      attempts: number;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "ResendSendError";
    this.resendName = options.resendName ?? null;
    this.statusCode = options.statusCode ?? null;
    this.attempts = options.attempts;
  }
}

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

/** Local development logs mail and OTPs instead of calling Resend.
 * Set EMAIL_DRY_RUN=false only to send real mail from a dev server. */
export function isEmailDryRun(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env["EMAIL_DRY_RUN"] !== "false"
  );
}

export function isEmailEnabled(): boolean {
  return Boolean(
    env.RESEND_API_KEY?.trim() && env.EMAIL_SENDER_ADDRESS?.trim(),
  );
}

/** Returns false when the send was skipped, so one-shot claims can be released. */
export async function ifEmailEnabled(
  domain: string,
  kind: string,
  organizationId: string,
  send: () => Promise<unknown>,
): Promise<boolean> {
  if (!isEmailEnabled()) {
    console.warn(`Email skipped (Resend not configured) - ${domain} ${kind}:`, {
      organizationId,
    });
    return false;
  }
  await send();
  return true;
}

function buildFromAddress(localPart: string): string {
  const name = env.EMAIL_SENDER_NAME || FALLBACK_SENDER_NAME;
  const base = env.EMAIL_SENDER_ADDRESS;

  if (!base) {
    throw new Error("EMAIL_SENDER_ADDRESS is not configured");
  }

  const email = base.includes("@") ? base : `${localPart}@${base}`;

  return `${name} <${email}>`;
}

/** Resend requires keys of 1-256 chars; longer composite keys are hashed deterministically. */
function normalizeIdempotencyKey(key: string): string {
  if (!key) return `auto:${randomUUID()}`;
  return key.length <= MAX_IDEMPOTENCY_KEY_LENGTH ? key : hashEmailAnchor(key);
}

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as ResendErrorLike;
  if (typeof candidate.name === "string" && candidate.name.length > 0) {
    // By name: 409 and 429 have retryable and permanent variants. Only a
    // *recognized* name is decisive; a generic `Error` name is not.
    if (
      RETRYABLE_RESEND_ERRORS.has(candidate.name) ||
      candidate.name === "AbortError" ||
      candidate.name === "TimeoutError" ||
      candidate.name === "TypeError" ||
      candidate.name === "FetchError"
    ) {
      return true;
    }
    if (DETERMINISTIC_RESEND_ERRORS.has(candidate.name)) return false;
  }
  if (typeof candidate.statusCode === "number") {
    return candidate.statusCode === 429 || candidate.statusCode >= 500;
  }
  // Unrecognized thrown values are programming errors, not transient failures.
  return false;
}

function toSendError(error: unknown, attempts: number): ResendSendError {
  if (error instanceof ResendSendError) return error;
  if (error && typeof error === "object") {
    const candidate = error as ResendErrorLike;
    return new ResendSendError(
      typeof candidate.message === "string"
        ? candidate.message
        : "Resend request failed",
      {
        resendName: typeof candidate.name === "string" ? candidate.name : null,
        statusCode: candidate.statusCode ?? null,
        attempts,
        cause: error,
      },
    );
  }
  return new ResendSendError(String(error), { attempts, cause: error });
}

function headerValue(
  headers: ResponseHeaders,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function retryDelayMs(attempt: number, headers: ResponseHeaders): number {
  const retryAfter = headerValue(headers, "retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1_000, MAX_RETRY_DELAY_MS * 2);
    }
  }
  const exponential = Math.min(
    BASE_RETRY_DELAY_MS * 2 ** attempt,
    MAX_RETRY_DELAY_MS,
  );
  return exponential + Math.floor(Math.random() * (exponential / 4));
}

export interface SendEmailResult {
  id?: string | undefined;
  skipped?: boolean | undefined;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  react: ReactElement;
  fromLocalPart: string;
  cc?: string | string[] | undefined;
  replyTo?: string | undefined;
  headers?: Record<string, string> | undefined;
  /** Total budget across all attempts. */
  timeoutMs?: number | undefined;
  /** Total attempts, including the first one. Clamped to 1-5. */
  maxAttempts?: number | undefined;
  /** Stable logical-send key; retries reuse it so Resend dedupes. */
  idempotencyKey?: string | null | undefined;
}

export async function sendEmail(
  params: SendEmailOptions,
): Promise<SendEmailResult> {
  // Dev dry-run: log and skip before any provider or rate-limit work.
  if (isEmailDryRun()) {
    const to = Array.isArray(params.to) ? params.to.join(", ") : params.to;
    console.warn(
      `[email:dry-run] ${params.subject} → ${to} (Resend not called)`,
    );
    return { skipped: true };
  }
  // Unconfigured Resend skips cleanly (single enablement choke point).
  if (!resend) {
    return { skipped: true };
  }

  const {
    to,
    subject,
    react,
    fromLocalPart,
    cc,
    replyTo,
    headers,
    timeoutMs = DEFAULT_SEND_TIMEOUT_MS,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    idempotencyKey,
  } = params;

  const toList = Array.isArray(to) ? to : [to];
  const ccList = cc ? (Array.isArray(cc) ? cc : [cc]) : [];

  const attemptsTotal = Math.max(1, Math.min(maxAttempts, MAX_ATTEMPTS));
  const key = normalizeIdempotencyKey(idempotencyKey ?? "");
  const payload = {
    from: buildFromAddress(fromLocalPart),
    to: Array.isArray(to) ? toList : (toList[0] as string),
    subject: sanitizeEmailSubject(subject),
    react,
    ...(ccList.length > 0 && {
      cc: Array.isArray(cc) ? ccList : (ccList[0] as string),
    }),
    ...(replyTo && { replyTo }),
    ...(headers && { headers }),
  };
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 0; attempt < attemptsTotal; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new ResendSendError(
        `Resend request timed out after ${timeoutMs}ms`,
        { attempts: attempt },
      );
    }

    const acquired = await resendRateLimiter.acquire(remaining);
    if (!acquired) {
      throw new ResendSendError(
        `Resend request timed out after ${timeoutMs}ms`,
        { attempts: attempt },
      );
    }

    // Waiting for a rate-limit token consumes part of the total budget.
    const remainingAfterWait = deadline - Date.now();
    if (remainingAfterWait <= 0) {
      throw new ResendSendError(
        `Resend request timed out after ${timeoutMs}ms`,
        { attempts: attempt },
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.min(remainingAfterWait, PER_ATTEMPT_TIMEOUT_MS),
    );

    try {
      const result = await resend.emails.send(payload, {
        idempotencyKey: key,
        signal: controller.signal,
      });

      if (result.error) {
        const failure = toSendError(result.error, attempt + 1);
        if (!isRetryableError(result.error) || attempt === attemptsTotal - 1) {
          throw failure;
        }
        const delay = retryDelayMs(attempt, result.headers);
        if (Date.now() + delay >= deadline) {
          throw new ResendSendError(
            `Resend request timed out after ${timeoutMs}ms`,
            { attempts: attempt + 1, cause: failure },
          );
        }
        await sleep(delay);
        continue;
      }

      return { id: result.data.id };
    } catch (error) {
      if (error instanceof ResendSendError) throw error;
      const failure = toSendError(error, attempt + 1);
      if (!isRetryableError(error) || attempt === attemptsTotal - 1) {
        throw failure;
      }
      const delay = retryDelayMs(attempt, null);
      if (Date.now() + delay >= deadline) {
        throw new ResendSendError(
          `Resend request timed out after ${timeoutMs}ms`,
          { attempts: attempt + 1, cause: failure },
        );
      }
      await sleep(delay);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new ResendSendError("Resend request failed after all attempts", {
    attempts: attemptsTotal,
  });
}
