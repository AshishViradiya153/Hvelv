/* @license Enterprise */

import type { SubStatus } from "@hvelv/db/enums";

export const PAYMENT_RECOVERY_POLLING_INTERVAL_MS = 3000;
const PAYMENT_RECOVERY_POLLING_MAX_ATTEMPTS = 10;

export type SubscriptionRecoveryResult<TBilling> =
  | { outcome: "recovered"; billing: TBilling }
  | { outcome: "unrecoverable" }
  | { outcome: "timedOut" };

function isPaymentOverdue(status: SubStatus | null | undefined): boolean {
  return status === "past_due" || status === "unpaid";
}

/** Polls until active; fetch failures/missing status never end the wait. */
export async function waitForSubscriptionRecovery<TBilling>({
  fetchBilling,
  getSubscriptionStatus,
  waitBeforeAttempt,
  maxAttempts = PAYMENT_RECOVERY_POLLING_MAX_ATTEMPTS,
}: {
  fetchBilling: () => Promise<TBilling>;
  getSubscriptionStatus: (billing: TBilling) => SubStatus | null | undefined;
  waitBeforeAttempt: () => Promise<unknown>;
  maxAttempts?: number;
}): Promise<SubscriptionRecoveryResult<TBilling>> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await waitBeforeAttempt();

    let billing: TBilling;
    try {
      billing = await fetchBilling();
    } catch {
      continue;
    }

    const subscriptionStatus = getSubscriptionStatus(billing);

    if (subscriptionStatus === "active") {
      return { outcome: "recovered", billing };
    }

    if (subscriptionStatus != null && !isPaymentOverdue(subscriptionStatus)) {
      return { outcome: "unrecoverable" };
    }
  }

  return { outcome: "timedOut" };
}
