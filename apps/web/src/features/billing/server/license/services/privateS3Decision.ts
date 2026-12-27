/* @license Enterprise */

import { canUseOrg, type SyncStatus } from "@hvelv/stripe/catalog";

import type { PrivateS3Access, PrivateS3State } from "../types";

type PrivateS3SubscriptionSlice =
  | {
      status: SyncStatus;
      accessDeniedAt: Date | null;
      suspendedAt: Date | null;
      privateS3CancelAt: Date | null;
      privateS3GraceEndsAt: Date | null;
      privateS3DisconnectedAt: Date | null;
    }
  | null
  | undefined;

export async function resolvePrivateS3Access(input: {
  sub: PrivateS3SubscriptionSlice;
  isEntitled: () => Promise<boolean>;
  billingEnabled?: boolean;
}): Promise<PrivateS3Access> {
  if (!input.billingEnabled) {
    return {
      state: "locked",
      canWrite: false,
      canRead: false,
      graceEndsAt: null,
    };
  }

  const { sub } = input;
  // Disconnect ends access before Stripe removes the entitlement at period end.
  if (sub?.privateS3DisconnectedAt) {
    return {
      state: "disconnected",
      canWrite: false,
      canRead: false,
      graceEndsAt: null,
    };
  }
  // Suspended or access-denied orgs never keep add-on access.
  if (sub?.suspendedAt || sub?.accessDeniedAt) {
    return {
      state: "locked",
      canWrite: false,
      canRead: false,
      graceEndsAt: null,
    };
  }

  // Cancellation outranks stale rows; only the read-only grace survives.
  const entitled = canUseOrg(sub?.status) && (await input.isEntitled());
  if (entitled) {
    const state: PrivateS3State = sub?.privateS3CancelAt
      ? "cancel_at_period_end"
      : sub?.status === "past_due"
        ? "past_due"
        : "active";
    return { state, canWrite: true, canRead: true, graceEndsAt: null };
  }

  const graceEndsAt = sub?.privateS3GraceEndsAt ?? null;
  if (graceEndsAt && graceEndsAt.getTime() > Date.now()) {
    return {
      state: "expired_read_only",
      canWrite: false,
      canRead: true,
      graceEndsAt,
    };
  }

  return {
    state: "locked",
    canWrite: false,
    canRead: false,
    graceEndsAt: null,
  };
}
