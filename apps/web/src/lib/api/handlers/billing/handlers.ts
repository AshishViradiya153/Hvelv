/* @license Enterprise */

import { SubscriptionDataError, type PlanUpdatePreview } from "@hvelv/stripe";
import { planAtLeast } from "@hvelv/stripe/catalog";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getEntitlements } from "@/features/billing/server/license";
import {
  addSeatSchema,
  planSelectionSchema,
  portalIntentSchema,
  privateS3SelectionSchema,
  setSeatSchema,
} from "@/features/billing/server/plans/schemas";
import { addSeat } from "@/features/billing/server/subscriptions/stripe/billing/addSeat";
import {
  listInvoices,
  listInvoiceYears,
} from "@/features/billing/server/subscriptions/stripe/billing/listInvoices";
import { reconcileOrganization } from "@/features/billing/server/subscriptions/stripe/billing/reconcile";
import { reduceSeats } from "@/features/billing/server/subscriptions/stripe/billing/reduceSeats";
import { continuePlan } from "@/features/billing/server/subscriptions/stripe/checkout/continuePlan";
import { createCardSession } from "@/features/billing/server/subscriptions/stripe/checkout/createCardSession";
import { createCheckout } from "@/features/billing/server/subscriptions/stripe/checkout/createCheckout";
import { createPortal } from "@/features/billing/server/subscriptions/stripe/checkout/createPortal";
import { persistPaymentMethod } from "@/features/billing/server/subscriptions/stripe/customers/persistPaymentMethod";
import { resolveHasCardResult } from "@/features/billing/server/subscriptions/stripe/customers/resolveHasCard";
import { previewPlanUpdate } from "@/features/billing/server/subscriptions/stripe/plans/previewPlanUpdate";
import { cancelScheduledSwitch } from "@/features/billing/server/subscriptions/stripe/plans/releaseScheduledPlan";
import { updatePlan } from "@/features/billing/server/subscriptions/stripe/plans/updatePlan";
import {
  addPrivateS3,
  cancelPrivateS3,
  loadPrivateS3View,
  previewPrivateS3,
} from "@/features/billing/server/subscriptions/stripe/privateS3/privateS3";
import { loadSubscription } from "@/features/billing/server/subscriptions/subscription";
import {
  recordTrialSyncFailure,
  recordTrialSyncSuccess,
} from "@/features/billing/server/subscriptions/trial/syncHealth";
import {
  type BillingStatus,
  type CheckoutUrl,
  type PlanSelection,
  type PortalUrl,
  type PrivateS3MutationOutcome,
  type PrivateS3Preview,
  type SeatQtyOutcome,
  type UpdatePlanOutcome,
} from "@/features/billing/server/types";
import { needsPaymentMethodForAccess } from "@/features/billing/shared/access";
import { canManageBilling } from "@/features/billing/shared/billingPermission";
import { parseCancelDimension } from "@/lib/api/handlers/billing/cancelDimension";
import { parseInvoiceYear } from "@/lib/api/handlers/billing/invoiceYear";

import "server-only";

import { NextResponse } from "next/server";

import { and, count, db, eq, isNotNull, ne } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { readCappedText } from "@/lib/api/bodyLimit";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import type { RouteParams } from "@/lib/api/routeParams";
import {
  buildCursorScope,
  signCursorParts,
  verifyCursorParts,
} from "@/lib/api/scopedCursor";
import { withRetry } from "@/lib/utils/retry";

function idempotencyKeyFrom(request: Request): string | undefined {
  return request.headers.get("Idempotency-Key")?.trim() || undefined;
}

/** Capped, tolerant JSON read: billing bodies are optional and may be empty. */
async function readJsonTolerant(request: Request): Promise<unknown> {
  try {
    const text = await readCappedText(request);
    if (!text.trim()) return null;
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // Malformed body is a client error, never default to a destructive action.
    if (error instanceof SyntaxError) {
      throw new ApiError({
        code: "bad_request",
        message: "Malformed JSON body",
      });
    }
    return null;
  }
}

function requireBillingEnabled(): void {
  if (!isBillingEnabled()) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Billing is not enabled",
    });
  }
}

async function parsePlanSelectionBody(
  request: Request,
  invalidMessage: string,
): Promise<PlanSelection> {
  const json = await readJsonTolerant(request);
  const parsed = planSelectionSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: invalidMessage,
    });
  }
  return parsed.data;
}

export async function getBilling(
  request: Request,
  context: OrganizationContext,

  _params: RouteParams,
) {
  let subscription: BillingStatus["subscription"] = null;
  let subscriptionLoadFailed = false;
  try {
    subscription = await loadSubscription(context.organizationId);
  } catch (error) {
    // Keep "could not load" distinct from "no plan" for gates and billing UI.
    subscriptionLoadFailed = true;
    console.error("[getBilling] loadSubscription failed", error);
  }

  const canManage = canManageBilling(context.role);
  const billingEnabled = isBillingEnabled();
  const entitlements = await getEntitlements(context.organizationId);

  const url = new URL(request.url);
  const accessOnly = url.searchParams.get("fields") === "access";
  const selectedYear = parseInvoiceYear(url.searchParams.get("year"));

  let invoices: BillingStatus["invoices"] = [];
  let hasPaymentMethod: boolean | null = null;
  let invoiceYears: number[] = [];
  let invoiceLoadFailed = false;
  let invoicesHasMore = false;
  let invoicesNextCursor: string | null = null;
  if (billingEnabled && subscription?.stripeCustomerId) {
    const stripeCustomerId = subscription.stripeCustomerId;
    if (!accessOnly) {
      // Wrap Stripe cursors in our signed scope (org + customer + year).
      const invoiceScope = buildCursorScope("billing-invoices", {
        organizationId: context.organizationId,
        stripeCustomerId,
        year: selectedYear,
      });
      const unwrapStripeCursor = (raw: string): string => {
        const parts = raw.split(".");
        if (parts.length < 3) {
          throw new ApiError({
            code: "bad_request",
            message: "Invalid cursor",
          });
        }
        const stripeId = parts.slice(0, -2).join(".");
        const sig = parts.slice(-2).join(".");
        if (
          !verifyCursorParts(invoiceScope, String(selectedYear), stripeId, sig)
        ) {
          throw new ApiError({
            code: "bad_request",
            message: "Invalid cursor",
          });
        }
        return stripeId;
      };
      const wrapStripeCursor = (stripeId: string): string =>
        `${stripeId}.${signCursorParts(invoiceScope, String(selectedYear), stripeId)}`;
      const cursorParamRaw =
        url.searchParams.get("cursor")?.trim() || undefined;
      const cursorParam = cursorParamRaw
        ? unwrapStripeCursor(cursorParamRaw)
        : undefined;
      const retryCtx = {
        organizationId: context.organizationId,
        stripeCustomerId,
      };
      const [result, yearsResult] = await Promise.all([
        withRetry(
          () =>
            listInvoices(stripeCustomerId, {
              year: selectedYear,
              ...(cursorParam ? { cursor: cursorParam } : {}),
            }),
          {
            label: "billing.listInvoices",
            attempts: 3,
            context: retryCtx,
            tags: { endpoint: "getBilling" },
          },
        ),
        withRetry(() => listInvoiceYears(stripeCustomerId), {
          label: "billing.listInvoiceYears",
          attempts: 2,
          context: retryCtx,
          tags: { endpoint: "getBilling" },
        }),
      ]);
      if (result.ok) {
        invoices = canManage
          ? result.value.invoices
          : result.value.invoices.map((invoice) => ({
              ...invoice,
              amountPaid: null,
            }));
        invoicesHasMore = result.value.hasMore;
        invoicesNextCursor = result.value.nextCursor
          ? wrapStripeCursor(result.value.nextCursor)
          : null;
      } else {
        invoiceLoadFailed = true;
      }
      const yearsSet = new Set<number>(yearsResult.ok ? yearsResult.value : []);
      if (result.ok) yearsSet.add(selectedYear);
      invoiceYears = [...yearsSet].sort((a, b) => b - a);
    }
    const billingCustomer = await db.query.BillingCustomer.findFirst({
      columns: { stripeCustomerId: true, hasPaymentMethod: true },
      where: { organizationId: context.organizationId },
    });
    const storedCard =
      billingCustomer?.stripeCustomerId === stripeCustomerId
        ? (billingCustomer.hasPaymentMethod ?? null)
        : null;
    hasPaymentMethod = storedCard;
    const cardRequired = needsPaymentMethodForAccess(subscription);
    const liveLookup =
      (!accessOnly || cardRequired) && hasPaymentMethod !== true;
    if (liveLookup || hasPaymentMethod == null) {
      const cardResult = await withRetry(
        async () => {
          const lookup = await resolveHasCardResult({
            stripeCustomerId,
            stripeSubId: subscription.stripeSubId,
          });
          // Keep Stripe failures tagged so withRetry can retry them.
          if (!lookup.ok) throw lookup.error;
          return lookup.value;
        },
        {
          label: "billing.resolveHasCardResult",
          attempts: 2,
          shouldRetry: () => true,
          context: {
            organizationId: context.organizationId,
            stripeCustomerId,
          },
          tags: { endpoint: "getBilling" },
        },
      );
      if (cardResult.ok) {
        hasPaymentMethod = cardResult.value;
        if (cardResult.value !== null && cardResult.value !== storedCard) {
          await persistPaymentMethod({
            organizationId: context.organizationId,
            stripeCustomerId,
            hasPaymentMethod: cardResult.value,
          });
        }
      } else if (storedCard == null) {
        hasPaymentMethod = null;
      }
      if (cardRequired) {
        if (hasPaymentMethod == null) {
          await recordTrialSyncFailure(
            context.organizationId,
            "card_lookup_failed",
          );
        } else if (hasPaymentMethod) {
          await recordTrialSyncSuccess(context.organizationId, new Date(), {
            hasCard: true,
          });
        }
      }
    } else if (cardRequired && hasPaymentMethod) {
      await recordTrialSyncSuccess(context.organizationId, new Date(), {
        hasCard: true,
      });
    }
  }

  // Grandfathered link features remain shown; write-path clamp strips on edit.
  let grandfatheredFeatures: BillingStatus["grandfatheredFeatures"] = null;
  const currentPlanKey = subscription?.planKey ?? null;
  if (!accessOnly && canManage && billingEnabled && currentPlanKey) {
    const needsPro = !planAtLeast(currentPlanKey, "pro");
    const needsBusinessPlus = !planAtLeast(currentPlanKey, "businessPlus");
    if (needsPro || needsBusinessPlus) {
      const orgId = context.organizationId;
      const countLinks = async (...conds: Parameters<typeof and>) => {
        const [row] = await db
          .select({ n: count() })
          .from(Link)
          .where(and(eq(Link.organizationId, orgId), ...conds));
        return row?.n ?? 0;
      };
      const [
        docDomainLinks,
        roomDomainLinks,
        indexFileLinks,
        notificationLinks,
      ] = await Promise.all([
        needsPro
          ? countLinks(
              isNotNull(Link.domainId),
              ne(Link.linkType, "DATAROOM_LINK"),
            )
          : Promise.resolve(0),
        needsBusinessPlus
          ? countLinks(
              isNotNull(Link.domainId),
              eq(Link.linkType, "DATAROOM_LINK"),
            )
          : Promise.resolve(0),
        needsBusinessPlus
          ? countLinks(eq(Link.enableIndexFile, true))
          : Promise.resolve(0),
        needsPro
          ? countLinks(eq(Link.enableNotification, true))
          : Promise.resolve(0),
      ]);
      const customDomainLinks = docDomainLinks + roomDomainLinks;
      if (customDomainLinks + indexFileLinks + notificationLinks > 0) {
        grandfatheredFeatures = {
          customDomainLinks,
          indexFileLinks,
          notificationLinks,
        };
      }
    }
  }

  // Project plan/status only; never expose Stripe IDs or payment pages.
  const safeSubscription =
    canManage || !subscription
      ? subscription
      : {
          ...subscription,
          stripeCustomerId: null,
          stripeSubId: null,
          planPriceId: null,
        };

  const privateS3 = await loadPrivateS3View(context.organizationId);

  const body: BillingStatus = {
    subscription: safeSubscription,
    canManage,
    invoices: canManage
      ? invoices
      : invoices.map((invoice) => ({ ...invoice, hostedInvoiceUrl: null })),
    billingEnabled,
    entitlements,
    privateS3: privateS3
      ? { ...privateS3, priceId: canManage ? privateS3.priceId : null }
      : null,
    hasPaymentMethod,
    invoiceYears,
    invoiceLoadFailed,
    grandfatheredFeatures,
    invoicesHasMore,
    invoicesNextCursor,
    subscriptionLoadFailed,
  };
  return NextResponse.json(body);
}

export async function postCheckout(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const selection = await parsePlanSelectionBody(
    request,
    "Invalid checkout request",
  );

  const result = await createCheckout({
    organizationId: context.organizationId,
    organizationSlug: context.organization.slug,
    ...selection,
  });

  const body: CheckoutUrl = result;
  return NextResponse.json(body);
}

export async function postCard(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const body = (await readJsonTolerant(request)) ?? {};
  const parsed = planSelectionSchema.parse(body);

  const result = await createCardSession({
    organizationId: context.organizationId,
    planKey: parsed.planKey,
    interval: parsed.interval,
    currency: parsed.currency,
    actorUserId: context.userId,
    actorEmail: context.userEmail,
  });
  return NextResponse.json(result);
}

export async function postContinuePlan(
  _request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const result = await continuePlan(context.organizationId);
  return NextResponse.json(result);
}

export async function postPortal(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const json = (await readJsonTolerant(request)) ?? {};
  const parsed = portalIntentSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Invalid portal request",
    });
  }
  const intent = parsed.data.intent ?? "payment";

  const result = await createPortal(
    context.organizationId,
    context.organization.slug,
    intent,
  );

  const body: PortalUrl = { url: result.url };
  return NextResponse.json(body);
}

export async function postUpdatePlan(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const selection = await parsePlanSelectionBody(
    request,
    "Invalid update plan request",
  );

  let result;
  try {
    result = await updatePlan({
      organizationId: context.organizationId,
      ...selection,
      idempotencyKey: idempotencyKeyFrom(request),
    });
  } catch (error) {
    if (error instanceof SubscriptionDataError) {
      throw new ApiError({
        code: "billing.catalog_price_unknown",
        message: "Subscription uses a price outside the active billing catalog",
      });
    }
    throw error;
  }

  const body: UpdatePlanOutcome = result;
  return NextResponse.json(body);
}

export async function postAddSeat(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const json = await readJsonTolerant(request);
  const parsed = addSeatSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError({
      code: "billing.invalid_seat_request",
      message: "Invalid add seat request",
    });
  }

  const result = await addSeat(
    context.organizationId,
    parsed.data.extraSeatQty,
    idempotencyKeyFrom(request),
  );
  const body: SeatQtyOutcome = result;
  return NextResponse.json(body);
}

export async function postReduceSeats(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const json = await readJsonTolerant(request);
  const parsed = setSeatSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError({
      code: "billing.invalid_seat_request",
      message: "Invalid seat request",
    });
  }

  const result = await reduceSeats(
    context.organizationId,
    parsed.data.extraSeatQty,
    idempotencyKeyFrom(request),
  );
  const body: SeatQtyOutcome = result;
  return NextResponse.json(body);
}

export async function postPreviewPlan(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();

  const selection = await parsePlanSelectionBody(
    request,
    "Invalid plan preview request",
  );

  let result;
  try {
    result = await previewPlanUpdate({
      organizationId: context.organizationId,
      ...selection,
    });
  } catch (error) {
    if (error instanceof SubscriptionDataError) {
      throw new ApiError({
        code: "billing.preview_unavailable",
        message: "Subscription uses a price outside the active billing catalog",
      });
    }
    throw error;
  }

  const body: PlanUpdatePreview = result;
  return NextResponse.json(body);
}

/** Cancel a scheduled plan/interval switch (dimension optional; default all). */
export async function postReleaseSchedule(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();
  const body: unknown = await readJsonTolerant(request);
  const dimension = parseCancelDimension(body);
  const released = await cancelScheduledSwitch(
    context.organizationId,
    dimension,
    idempotencyKeyFrom(request),
  );
  return NextResponse.json({ released });
}

/** Manual catch-up when a Stripe webhook was missed or delayed. */
export async function postSyncBilling(
  _request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();
  const synced = await reconcileOrganization(context.organizationId);
  return NextResponse.json({ synced });
}

/** Preview the add-on invoice. */
export async function postPrivateS3Preview(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();
  const parsed = privateS3SelectionSchema.safeParse(
    await readJsonTolerant(request),
  );
  if (!parsed.success) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Invalid Private S3 storage preview request",
    });
  }
  const body: PrivateS3Preview = await previewPrivateS3({
    organizationId: context.organizationId,
    ...parsed.data,
  });
  return NextResponse.json(body);
}

export async function postPrivateS3Add(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();
  const parsed = privateS3SelectionSchema.safeParse(
    await readJsonTolerant(request),
  );
  if (!parsed.success) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Invalid Private S3 storage request",
    });
  }
  const body: PrivateS3MutationOutcome = await addPrivateS3(
    { organizationId: context.organizationId, ...parsed.data },
    idempotencyKeyFrom(request),
  );
  return NextResponse.json(body);
}

export async function postPrivateS3Cancel(
  request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  requireBillingEnabled();
  const body: PrivateS3MutationOutcome = await cancelPrivateS3(
    context.organizationId,
    idempotencyKeyFrom(request),
  );
  return NextResponse.json(body);
}
