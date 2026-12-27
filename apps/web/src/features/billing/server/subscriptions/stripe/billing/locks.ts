/* @license Enterprise */

import "server-only";

import { db, sql, type DbOrTx } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isLockTimeout } from "@/lib/db/pgDriverError";

/** Serializes subscription projection, invoice status and their mail side effects. */
export async function lockBillingSync(
  tx: DbOrTx,
  organizationId: string,
): Promise<void> {
  await advisoryXactLock(tx, `billing-sync:${organizationId}`);
}

/** One advisory-lock transaction; Stripe calls may run under it. */
async function withBillingLock<T>(
  key: string,
  fn: (tx: DbOrTx) => Promise<T>,
): Promise<T> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '10s'`);
      await tx.execute(
        sql`SET LOCAL idle_in_transaction_session_timeout = '0'`,
      );
      await advisoryXactLock(tx, key);
      return fn(tx);
    });
  } catch (error) {
    // A concurrent billing mutation holds the lock: surface a retryable
    // 503 instead of a raw lock-timeout 500 (the double-admin case this
    // lock exists to serialize must fail cleanly, not opaquely).
    if (isLockTimeout(error)) {
      throw new ApiError({
        code: "service_unavailable",
        message: "Billing is busy. Please try again.",
        headers: { "Retry-After": "2" },
      });
    }
    throw error;
  }
}

export function withSubscriptionStartLock<T>(
  organizationId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withBillingLock(`billing-start:${organizationId}`, fn);
}

/** Single write lock for seat and plan/schedule mutations: the two must
 * never race each other, so they deliberately share one advisory key. */
export function withBillingWriteLock<T>(
  organizationId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withBillingLock(`billing:write:${organizationId}`, fn);
}

/** Hold across the trial check and Stripe creation, not just the check. */
export function withUserTrialLock<T>(
  userId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withBillingLock(`billing-trial-limit:${userId}`, fn);
}

export function withEntitlementLock<T>(
  organizationId: string,
  fn: (tx: DbOrTx) => Promise<T>,
): Promise<T> {
  return withBillingLock(`billing-entitlements:${organizationId}`, fn);
}
