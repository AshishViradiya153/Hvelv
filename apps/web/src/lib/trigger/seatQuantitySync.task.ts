/* @license Enterprise */

import { logger, task } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";
import {
  getSchedulePhases,
  resolvePhaseState,
  subExtraQty,
  toSubSnapshot,
} from "@hvelv/stripe";
import { asCurrency, getPlanCatalog } from "@hvelv/stripe/catalog";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { seatCounts } from "@/features/billing/server/subscriptions/seatCounts";
import { applySubscriptionUpdate } from "@/features/billing/server/subscriptions/stripe/billing/applySubscriptionUpdate";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withBillingWriteLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import {
  computeTargetExtraSeats,
  seatTargetClamped,
} from "@/features/billing/shared/subscriptions/seatTarget";

/** 6h-coalesced seat quantity sync: recomputes at run time. */
export const seatQuantitySync = task({
  id: "seat-quantity-sync",
  retry: { maxAttempts: 5 },
  run: async (payload: { organizationId: string }) => {
    if (!isBillingEnabled()) return { skipped: "billing_disabled" };

    return withBillingWriteLock(payload.organizationId, async () => {
      const row = await db.query.OrgSubscription.findFirst({
        columns: { stripeSubId: true },
        where: { organizationId: payload.organizationId },
      });
      if (!row?.stripeSubId) {
        return { skipped: "subscription_unavailable" };
      }

      const counts = await seatCounts(payload.organizationId);
      if (!counts) return { skipped: "missing_caps" };

      const stripe = getStripeClient();
      const current = await stripe.subscriptions.retrieve(row.stripeSubId, {
        expand: ["schedule"],
      });
      if (current.metadata["organizationId"] !== payload.organizationId) {
        return { skipped: "ownership_mismatch" };
      }
      // Stripe is authoritative for plan allowance and status; DB can lag.
      const snapshot = toSubSnapshot(current);
      if (
        (snapshot.status !== "active" && snapshot.status !== "trialing") ||
        snapshot.cancelAtEnd
      ) {
        return { skipped: "subscription_unavailable" };
      }

      // Quantities land on the pending phase when one exists, so the target
      // must be computed against THAT phase's included seats, not current.
      const { nextPhase } = getSchedulePhases(
        current.schedule && typeof current.schedule === "object"
          ? current.schedule
          : null,
      );
      const nextPlanKey = nextPhase
        ? resolvePhaseState(nextPhase.items).planKey
        : null;
      const included = nextPlanKey
        ? getPlanCatalog(nextPlanKey).includedSeats
        : snapshot.included;
      const usage = {
        included,
        members: counts.members,
        pendingInvites: counts.pendingInvites,
      };
      const targetExtra = computeTargetExtraSeats(usage);
      if (seatTargetClamped(usage)) {
        logger.error("[seat-quantity-sync] seat target clamped", {
          organizationId: payload.organizationId,
          ...usage,
        });
      }

      // Never reclaim surplus automatically: it is indistinguishable from a
      // deliberate AddSeats purchase, and a reduction only credits later.
      // Admins reduce explicitly; this task only covers usage.
      const currentExtra = subExtraQty(current);
      if (targetExtra <= currentExtra) {
        logger.info("[seat-quantity-sync] seats already cover usage", {
          organizationId: payload.organizationId,
          targetExtra,
          currentExtra,
        });
        return { synced: false, targetExtra, currentExtra };
      }

      const outcome = await applySubscriptionUpdate({
        organizationId: payload.organizationId,
        stripeSubId: row.stripeSubId,
        stripe,
        update: {
          kind: "quantities",
          currency: asCurrency(current.currency),
          extraSeatQty: targetExtra,
        },
      });

      logger.info("[seat-quantity-sync] synced", {
        organizationId: payload.organizationId,
        targetExtra,
        deferred: outcome.deferred,
      });
      return { synced: true, targetExtra };
    });
  },
});
