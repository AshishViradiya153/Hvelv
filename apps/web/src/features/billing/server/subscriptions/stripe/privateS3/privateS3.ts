/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { and, count, db, eq } from "@hvelv/db";
import { document, DocumentVersion, OrgSubscription } from "@hvelv/db/schema";
import {
  addonPriceForPhaseItems,
  addonPriceForPriceId,
  asCurrency,
  createSubscriptionSchedule,
  getAddonPriceId,
  getSchedulePhases,
  getSubscriptionPlanKey,
  hashedIdempotencyKey,
  hasPendingUpdate,
  hasScheduledCancel,
  isActiveSchedule,
  phaseItemsWithAddon,
  phaseItemsWithoutAddon,
  PRORATED_PAYMENT_BEHAVIOR,
  refId,
  resolvePhaseTargetPrices,
  subAddonItem,
  subCurrency,
  subExtraQty,
  subInterval,
  subscriptionPeriodEnd,
  toPhaseUpdateParams,
  updateNeedsPay,
  updateSubscriptionSchedulePhases,
  type Currency,
  type Interval,
  type PhaseTargetPrices,
} from "@hvelv/stripe";

import {
  getPrivateS3Access,
  trySyncEntitlements,
} from "@/features/billing/server/license";
import type {
  PrivateS3MutationOutcome,
  PrivateS3Preview,
  PrivateS3View,
} from "@/features/billing/server/types";
import { ApiError } from "@/lib/api/errors";

import { getStripeClient } from "../billing/client";
import { withBillingWriteLock } from "../billing/locks";
import { syncFromStripe } from "../billing/syncSubscription";

type AddonInput = {
  organizationId: string;
  currency: Currency;
  interval: Interval;
  stripe?: Stripe | undefined;
};

const ADDON_ITEM_METADATA = { hvelvAddon: "privateS3" } as const;

function activeScheduleOf(sub: Stripe.Subscription) {
  const schedule =
    typeof sub.schedule === "object" && sub.schedule ? sub.schedule : null;
  return schedule && isActiveSchedule(schedule) ? schedule : null;
}

/** Preserve end_behavior=cancel when rewriting phases. */
function scheduleEndBehavior(
  schedule: Stripe.SubscriptionSchedule,
): "release" | "cancel" {
  return schedule.end_behavior === "cancel" ? "cancel" : "release";
}

async function loadSubContext(
  stripe: Stripe,
  organizationId: string,
): Promise<{
  row: typeof OrgSubscription.$inferSelect;
  sub: Stripe.Subscription;
}> {
  const row = await db.query.OrgSubscription.findFirst({
    where: { organizationId },
  });
  if (!row?.stripeSubId) {
    throw new ApiError({
      code: "bad_request",
      message: "No active subscription to manage Private S3 storage",
    });
  }
  const sub = await stripe.subscriptions.retrieve(row.stripeSubId, {
    expand: ["schedule"],
  });
  if (sub.metadata["organizationId"] !== organizationId) {
    throw new ApiError({
      code: "forbidden",
      message: "Subscription does not belong to this organization",
    });
  }
  // Verify customer ownership, not just metadata.
  const customerId = refId(sub.customer);
  if (!customerId || customerId !== row.stripeCustomerId) {
    throw new ApiError({
      code: "forbidden",
      message: "Subscription customer does not belong to this organization",
    });
  }
  return { row, sub };
}

function assertPurchasable(sub: Stripe.Subscription): void {
  if (hasPendingUpdate(sub)) {
    throw new ApiError({
      code: "billing.pending_update",
      message:
        "Complete the pending billing change before modifying Private S3 storage",
    });
  }
  if (hasScheduledCancel(sub)) {
    throw new ApiError({
      code: "bad_request",
      message: "Continue your plan before adding Private S3 storage",
    });
  }
  if (sub.status !== "active" && sub.status !== "trialing") {
    throw new ApiError({
      code: "billing.seat_requires_active",
      message:
        "Resolve your billing status before modifying Private S3 storage",
    });
  }
}

/** Trials stay free: the add-on starts billing when the trial converts. */
function addonProrationBehavior(
  sub: Stripe.Subscription,
): "none" | "always_invoice" {
  return sub.status === "trialing" ? "none" : "always_invoice";
}

function assertSameCurrencyAndInterval(
  sub: Stripe.Subscription,
  input: AddonInput,
): {
  currency: Currency;
  interval: Interval;
  addonPriceId: string;
} {
  const currency = subCurrency(sub);
  const interval = subInterval(sub);
  if (asCurrency(input.currency) !== currency) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Private S3 storage must match your current subscription currency",
    });
  }
  if (input.interval !== interval) {
    throw new ApiError({
      code: "bad_request",
      message: "Change your billing interval before adding Private S3 storage",
    });
  }
  const addonPriceId = getAddonPriceId({
    addonKey: "privateS3",
    currency,
    interval,
  });
  if (!addonPriceId) {
    throw new ApiError({
      code: "bad_request",
      message: `Private S3 storage is unavailable for ${currency}/${interval}`,
    });
  }
  return { currency, interval, addonPriceId };
}

function targetPricesFor(sub: Stripe.Subscription): PhaseTargetPrices {
  return resolvePhaseTargetPrices({
    planKey: getSubscriptionPlanKey(sub),
    interval: subInterval(sub),
    currency: subCurrency(sub),
    extraSeatQty: subExtraQty(sub),
  });
}

/** Current state + projected add-on price. */
export async function loadPrivateS3View(
  organizationId: string,
): Promise<PrivateS3View | null> {
  const [access, sub, files] = await Promise.all([
    getPrivateS3Access(organizationId),
    db.query.OrgSubscription.findFirst({
      columns: {
        currency: true,
        interval: true,
        privateS3PriceId: true,
        privateS3CancelAt: true,
        privateS3GraceEndsAt: true,
      },
      where: { organizationId },
    }),
    db
      .select({ n: count() })
      .from(DocumentVersion)
      .innerJoin(document, eq(document.id, DocumentVersion.documentId))
      .where(
        and(
          eq(document.organizationId, organizationId),
          eq(DocumentVersion.storageType, "S3_PATH"),
        ),
      ),
  ]);
  if (!sub) return null;
  const addonRef = sub.privateS3PriceId
    ? addonPriceForPriceId(sub.privateS3PriceId)
    : null;
  return {
    state: access.state,
    currency: addonRef?.currency ?? asCurrency(sub.currency),
    interval:
      addonRef?.interval ?? (sub.interval === "year" ? "year" : "month"),
    priceId: sub.privateS3PriceId,
    cancelAt: sub.privateS3CancelAt?.toISOString() ?? null,
    graceEndsAt: sub.privateS3GraceEndsAt?.toISOString() ?? null,
    existingFiles: files[0]?.n ?? 0,
  };
}

export async function previewPrivateS3(
  input: AddonInput,
): Promise<PrivateS3Preview> {
  const stripe = input.stripe ?? getStripeClient();
  const { sub } = await loadSubContext(stripe, input.organizationId);
  assertPurchasable(sub);
  const { currency, interval, addonPriceId } = assertSameCurrencyAndInterval(
    sub,
    input,
  );

  const addonItem = subAddonItem(sub);
  const schedule = activeScheduleOf(sub);
  const nextPhase = schedule
    ? getSchedulePhases(schedule).nextPhase
    : undefined;
  const nextHasAddon =
    !nextPhase ||
    nextPhase.items.some(
      (item) =>
        addonPriceForPriceId(
          typeof item.price === "string" ? item.price : item.price.id,
        ) !== null,
    );
  if (addonItem && addonItem.price.id === addonPriceId && nextHasAddon) {
    return { amountDue: 0, currency, interval, priceId: addonPriceId };
  }

  // One entry per line id; reprice an existing add-on in place.
  const items: Stripe.InvoiceCreatePreviewParams.SubscriptionDetails.Item[] =
    sub.items.data.map((item) =>
      item.id === addonItem?.id
        ? {
            id: item.id,
            price: addonPriceId,
            quantity: 1,
            metadata: ADDON_ITEM_METADATA,
          }
        : {
            id: item.id,
            ...(item.price.id ? { price: item.price.id } : {}),
            ...(item.quantity != null ? { quantity: item.quantity } : {}),
          },
    );
  if (!addonItem) {
    items.push({
      price: addonPriceId,
      quantity: 1,
      metadata: ADDON_ITEM_METADATA,
    });
  }

  const invoice = await stripe.invoices.createPreview({
    customer: refId(sub.customer) ?? "",
    subscription: sub.id,
    subscription_details: {
      items,
      proration_behavior: addonProrationBehavior(sub),
    },
  });
  return {
    amountDue: invoice.amount_due,
    currency,
    interval,
    priceId: addonPriceId,
  };
}

/** Attach or reactivate the add-on line. */
export async function addPrivateS3(
  input: AddonInput,
  idempotencyKey?: string,
): Promise<PrivateS3MutationOutcome> {
  return withBillingWriteLock(input.organizationId, async () => {
    const stripe = input.stripe ?? getStripeClient();
    const { sub } = await loadSubContext(stripe, input.organizationId);
    assertPurchasable(sub);
    const { addonPriceId } = assertSameCurrencyAndInterval(sub, input);
    const key = hashedIdempotencyKey(
      "private-s3-add",
      [input.organizationId, sub.id, addonPriceId],
      idempotencyKey ?? null,
    );
    const addonItem = subAddonItem(sub);
    const schedule = activeScheduleOf(sub);

    if (schedule) {
      const { currentPhase, nextPhase } = getSchedulePhases(schedule);
      if (!currentPhase) {
        throw new ApiError({
          code: "bad_request",
          message: "Subscription schedule has no current phase",
        });
      }
      const boundary =
        nextPhase?.start_date ??
        subscriptionPeriodEnd(sub) ??
        currentPhase.end_date;
      const currentParams = toPhaseUpdateParams(currentPhase);
      const currentHasAddon = currentParams.items.some(
        (item) => addonPriceForPriceId(item.price ?? "") !== null,
      );
      const nextHasAddon = nextPhase
        ? toPhaseUpdateParams(nextPhase).items.some(
            (item) => addonPriceForPriceId(item.price ?? "") !== null,
          )
        : false;
      const current = {
        ...currentParams,
        end_date: boundary,
        items: currentHasAddon
          ? currentParams.items
          : phaseItemsWithAddon(currentParams.items, addonPriceId),
        proration_behavior:
          currentHasAddon || sub.status === "trialing"
            ? ("none" as const)
            : ("always_invoice" as const),
      };
      const next = nextPhase
        ? {
            start_date: nextPhase.start_date,
            end_date: nextPhase.end_date,
            items: phaseItemsWithAddon(
              toPhaseUpdateParams(nextPhase).items,
              addonPriceForPhaseItems(nextPhase.items, "privateS3") ??
                addonPriceId,
            ),
            proration_behavior: "none" as const,
          }
        : {
            start_date: boundary,
            items: phaseItemsWithAddon(
              toPhaseUpdateParams(currentPhase).items,
              addonPriceId,
            ),
            proration_behavior: "none" as const,
          };
      // Skip schedule updates when both phases already carry the add-on.
      if (!nextPhase || !currentHasAddon || !nextHasAddon) {
        await updateSubscriptionSchedulePhases(
          stripe,
          schedule.id,
          [current, next],
          {
            ...(schedule.metadata ?? {}),
            organizationId: input.organizationId,
          },
          input.organizationId,
          idempotencyKey ?? null,
          scheduleEndBehavior(schedule),
        );
      }
    } else if (addonItem && addonItem.price.id === addonPriceId) {
      // Already live with no pending removal: nothing to do.
      return {
        success: true,
        state:
          (await loadPrivateS3View(input.organizationId))?.state ?? "active",
        paymentRequired: false,
      };
    } else {
      await stripe.subscriptions.update(
        sub.id,
        {
          items: [
            {
              ...(addonItem ? { id: addonItem.id } : {}),
              price: addonPriceId,
              quantity: 1,
              metadata: ADDON_ITEM_METADATA,
            },
          ],
          proration_behavior: addonProrationBehavior(sub),
          payment_behavior: PRORATED_PAYMENT_BEHAVIOR,
        },
        { idempotencyKey: key },
      );
    }

    const fresh = await stripe.subscriptions.retrieve(sub.id, {
      expand: ["schedule"],
    });
    await syncFromStripe(fresh, {
      organizationId: input.organizationId,
      force: true,
    });
    await db
      .update(OrgSubscription)
      .set({
        privateS3CancelAt: null,
        privateS3GraceEndsAt: null,
        privateS3DisconnectedAt: null,
      })
      .where(eq(OrgSubscription.organizationId, input.organizationId));
    await trySyncEntitlements(stripe, {
      organizationId: input.organizationId,
      stripeCustomerId: refId(fresh.customer) ?? "",
    });
    const view = await loadPrivateS3View(input.organizationId);
    return {
      success: true,
      state: view?.state ?? "active",
      paymentRequired: updateNeedsPay(fresh),
    };
  });
}

/** Remove the add-on at period end via a schedule phase. */
export async function cancelPrivateS3(
  organizationId: string,
  idempotencyKey?: string,
  stripeInput?: Stripe,
): Promise<PrivateS3MutationOutcome> {
  return withBillingWriteLock(organizationId, async () => {
    const stripe = stripeInput ?? getStripeClient();
    const { sub } = await loadSubContext(stripe, organizationId);
    if (hasPendingUpdate(sub)) {
      throw new ApiError({
        code: "billing.pending_update",
        message:
          "Complete the pending billing change before modifying Private S3 storage",
      });
    }
    const addonItem = subAddonItem(sub);
    if (!addonItem) {
      return {
        success: true,
        state: (await loadPrivateS3View(organizationId))?.state ?? "locked",
        paymentRequired: false,
      };
    }
    const periodEnd = subscriptionPeriodEnd(sub);
    if (!periodEnd) {
      throw new ApiError({
        code: "bad_request",
        message: "Subscription has no current period end",
      });
    }
    if (hasScheduledCancel(sub)) {
      // Base-plan cancel already removes every item; do not rewrite it.
      await db
        .update(OrgSubscription)
        .set({
          privateS3CancelAt: new Date(periodEnd * 1000),
          privateS3GraceEndsAt: null,
        })
        .where(eq(OrgSubscription.organizationId, organizationId));
      return {
        success: true,
        state: "cancel_at_period_end",
        paymentRequired: false,
      };
    }

    let schedule = activeScheduleOf(sub);
    if (!schedule) {
      schedule = await createSubscriptionSchedule(
        stripe,
        sub.id,
        organizationId,
        targetPricesFor(sub),
        periodEnd,
        idempotencyKey ?? null,
      );
    }
    const { currentPhase, nextPhase } = getSchedulePhases(schedule);
    if (!currentPhase) {
      throw new ApiError({
        code: "bad_request",
        message: "Subscription schedule has no current phase",
      });
    }
    const boundary = nextPhase?.start_date ?? periodEnd;
    const current = toPhaseUpdateParams(currentPhase, Date.now());
    const basePhase = nextPhase ?? currentPhase;
    const nextItems = phaseItemsWithoutAddon(
      toPhaseUpdateParams(basePhase, Date.now()).items,
    );
    const next = {
      start_date: boundary,
      items: nextItems,
      proration_behavior: "none" as const,
    };
    await updateSubscriptionSchedulePhases(
      stripe,
      schedule.id,
      [{ ...current, end_date: boundary }, next],
      { ...(schedule.metadata ?? {}), organizationId },
      organizationId,
      idempotencyKey ?? null,
      scheduleEndBehavior(schedule),
    );
    const fresh = await stripe.subscriptions.retrieve(sub.id, {
      expand: ["schedule"],
    });
    await syncFromStripe(fresh, { organizationId, force: true });
    // Preserve the scheduled removal while the current phase still bills it.
    await db
      .update(OrgSubscription)
      .set({
        privateS3CancelAt: new Date(boundary * 1000),
        privateS3GraceEndsAt: null,
      })
      .where(eq(OrgSubscription.organizationId, organizationId));
    return {
      success: true,
      state: "cancel_at_period_end",
      paymentRequired: false,
    };
  });
}
