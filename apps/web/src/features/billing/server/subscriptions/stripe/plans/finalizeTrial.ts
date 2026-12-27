/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import { isStripeCardError, refId, type PlanKey } from "@hvelv/stripe";

import { trySyncEntitlements } from "@/features/billing/server/license";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withUserTrialLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import { syncFromStripe } from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { queueWelcome } from "@/features/billing/server/subscriptions/trial/mail";
import { hasReachedTrialLimit } from "@/features/billing/server/subscriptions/trial/trialLimit";

/** Stripe refuses trial-end without a payment method; that refusal is deterministic, not transient. */
function isMissingPaymentMethodRefusal(error: unknown): boolean {
  return error instanceof Error && /payment method/i.test(error.message);
}

export async function finalizeTrial(input: {
  organizationId: string;
  planKey: PlanKey;
  stripeSub: Stripe.Subscription;
  welcome?: boolean | undefined;
  /** Actor whose trial budget this consumes; every creation path stamps it. */
  actorUserId: string;
  /** Caller already holds withUserTrialLock for this user (startStripeTrial). */
  trialLockHeld?: boolean | undefined;
}): Promise<Date> {
  const { organizationId, planKey, welcome = true } = input;
  let stripeSub = input.stripeSub;

  const persist = async (): Promise<void> => {
    await syncFromStripe(stripeSub, {
      organizationId,
      planKey,
      force: true,
    });
  };

  // Object holder: a closure assignment is invisible to control-flow analysis.
  const stripState = { stripped: false };
  // Completion-time recheck under the trial lock: parallel sessions can all
  // pass at creation. The check AND the write that makes this trial visible
  // to the next check run inside the lock, or two finalizes both grant.
  if (stripeSub.trial_end && stripeSub.status === "trialing") {
    const trialUserId = input.actorUserId;
    const checkStripAndPersist = async (): Promise<void> => {
      const actorUser = await db.query.User.findFirst({
        columns: { email: true },
        where: { id: trialUserId },
      });
      if (
        await hasReachedTrialLimit(
          trialUserId,
          actorUser?.email,
          organizationId,
        )
      ) {
        console.warn(
          "[billing] Stripping trial at finalize: concurrent-trial limit reached",
          { organizationId },
        );
        // One retry for transients; deterministic card/no-payment-method
        // refusals persist as-is. Anything else rethrows so the delivery
        // retries instead of granting over the cap.
        for (let attempt = 0; ; attempt++) {
          try {
            stripeSub = await getStripeClient().subscriptions.update(
              stripeSub.id,
              { trial_end: "now" },
            );
            stripState.stripped = true;
            break;
          } catch (error) {
            if (
              isStripeCardError(error) ||
              isMissingPaymentMethodRefusal(error)
            ) {
              console.warn(
                "[billing] trial strip refused (no payment method); syncing as-is",
                {
                  organizationId,
                  subscriptionId: stripeSub.id,
                  error: error instanceof Error ? error.name : "unknown",
                },
              );
              break;
            }
            if (attempt >= 1) throw error;
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
        }
      }
      await persist();
    };
    if (input.trialLockHeld) {
      await checkStripAndPersist();
    } else {
      await withUserTrialLock(trialUserId, checkStripAndPersist);
    }
  } else {
    await persist();
  }

  const row = await db.query.OrgSubscription.findFirst({
    columns: { trialEndsAt: true },
    where: { organizationId },
  });

  // A stripped trial converts the sub (persist clears trialEndsAt and
  // Stripe may drop trial_end): only a still-trialing sub without an end
  // is an error — throwing after persist would redeliver-loop the webhook.
  const endsAt =
    row?.trialEndsAt ??
    (stripeSub.trial_end ? new Date(stripeSub.trial_end * 1000) : null) ??
    (stripState.stripped
      ? new Date()
      : stripeSub.status === "trialing"
        ? null
        : new Date(
            (stripeSub.items.data[0]?.current_period_end ?? 0) * 1000 ||
              Date.now(),
          ));

  if (!endsAt) {
    throw new Error(
      `Stripe trial for org ${organizationId} is missing trial_end`,
    );
  }

  const customerId = refId(stripeSub.customer);
  if (customerId) {
    await trySyncEntitlements(getStripeClient(), {
      organizationId,
      stripeCustomerId: customerId,
    });
  }
  if (welcome) {
    queueWelcome(organizationId);
  }
  return endsAt;
}
