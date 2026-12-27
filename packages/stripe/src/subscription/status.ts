import { SUB_STATUS_VALUES } from "@hvelv/shared/lib/subscriptionStatus";

import type { SyncStatus } from "../org/subscriptionStatus.js";
import { SubscriptionDataError } from "./subscriptionMeta.js";

export type { SyncStatus } from "../org/subscriptionStatus.js";

export function toSyncStatus(status: string): SyncStatus {
  const known: readonly string[] = SUB_STATUS_VALUES;
  if (known.includes(status)) return status as SyncStatus;
  throw new SubscriptionDataError(
    `Unknown Stripe subscription status: ${status}`,
  );
}
