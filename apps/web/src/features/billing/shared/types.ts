import { z } from "zod";

import { SUB_STATUS_VALUES, type SubStatus } from "@hvelv/db/enums";
import {
  CURRENCIES,
  INTERVALS,
  INVOICE_STATUS_VALUES,
  PLAN_KEYS,
  type Currency,
  type Interval,
  type InvoiceStatus,
  type PlanKey,
} from "@hvelv/stripe/catalog";

import {
  ENTITLEMENT_KEYS,
  type EntitlementKey,
  type Entitlements,
} from "@/features/billing/shared/entitlements.ts";

export type { SubStatus } from "@hvelv/db/enums";

export type UpdatableSubStatus = Extract<SubStatus, "active" | "trialing">;

export type PlanSelection = {
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
};

export type PlanIntent = "subscribe" | "update";

export type InvoiceView = {
  id: string;
  created: string;
  /** Null when Stripe carries no planKey metadata; never defaulted to a plan. */
  planKey: PlanKey | null;
  status: InvoiceStatus | "unknown";
  amountPaid: number | null;
  currency: string;
  hostedInvoiceUrl: string | null;
};

/** Links still carrying convenience features above the current plan (downgrade). */
type GrandfatheredLinkFeatures = {
  customDomainLinks: number;
  indexFileLinks: number;
  notificationLinks: number;
};

export type PrivateS3State =
  | "locked"
  | "active"
  | "cancel_at_period_end"
  | "past_due"
  | "expired_read_only"
  | "disconnected";

export type PrivateS3View = {
  state: PrivateS3State;
  currency: Currency;
  interval: Interval;
  priceId: string | null;
  cancelAt: string | null;
  graceEndsAt: string | null;
  /** Existing versions; users move these manually. */
  existingFiles: number;
};

export type PrivateS3Preview = {
  amountDue: number;
  currency: Currency;
  interval: Interval;
  priceId: string;
};

export type PrivateS3MutationOutcome = {
  success: true;
  state: PrivateS3State;
  paymentRequired: boolean;
};

export type BillingStatus = {
  subscription: SubView | null;
  canManage: boolean;
  invoices: InvoiceView[];
  billingEnabled: boolean;
  entitlements: Entitlements;
  privateS3: PrivateS3View | null;
  hasPaymentMethod: boolean | null;
  invoiceYears: number[];
  /** Convenience link features above the current plan, kept until edited. */
  grandfatheredFeatures?: GrandfatheredLinkFeatures | null | undefined;
  /** More invoices exist for the selected year; fetch the next cursor page. */
  invoicesHasMore?: boolean | undefined;
  invoicesNextCursor?: string | null | undefined;
  invoiceLoadFailed?: boolean | undefined;
  /** Lookup failure, not "no subscription": a transient DB error must never mean the org has no plan. */
  subscriptionLoadFailed?: boolean | undefined;
};

const subViewSchema = z.looseObject({
  status: z.enum(SUB_STATUS_VALUES),
  planKey: z.enum(PLAN_KEYS).nullable(),
  trialEndsAt: z.string().nullable(),
  periodEnd: z.string().nullable(),
  interval: z.enum(INTERVALS),
  currency: z.enum(CURRENCIES),
  stripeCustomerId: z.string().nullable(),
  stripeSubId: z.string().nullable(),
  planPriceId: z.string().nullable().optional(),
  nextPlanKey: z.enum(PLAN_KEYS).nullable().optional(),
  nextInterval: z.enum(INTERVALS).nullable().optional(),
  nextSeats: z.number().nullable().optional(),
  nextHasPrivateS3: z.boolean().optional(),
  nextPhaseStart: z.string().nullable().optional(),
  cancelAtEnd: z.boolean(),
  seats: z.number(),
  included: z.number(),
  members: z.number().optional(),
  accessDeniedAt: z.string().nullable(),
  suspendedAt: z.string().nullable(),
});

export type SubView = z.infer<typeof subViewSchema>;

const invoiceViewSchema = z.looseObject({
  id: z.string(),
  created: z.string(),
  planKey: z.enum(PLAN_KEYS).nullable(),
  status: z.union([z.enum(INVOICE_STATUS_VALUES), z.literal("unknown")]),
  amountPaid: z.number().nullable(),
  currency: z.string(),
  hostedInvoiceUrl: z.string().nullable(),
});

const entitlementsShape = Object.fromEntries(
  ENTITLEMENT_KEYS.map((key) => [key, z.boolean()]),
) as Record<EntitlementKey, z.ZodBoolean>;

const entitlementsSchema: z.ZodType<Entitlements> = z.object(entitlementsShape);

const privateS3ViewSchema = z.looseObject({
  state: z.enum([
    "locked",
    "active",
    "cancel_at_period_end",
    "past_due",
    "expired_read_only",
    "disconnected",
  ]),
  currency: z.enum(CURRENCIES),
  interval: z.enum(INTERVALS),
  priceId: z.string().nullable(),
  cancelAt: z.string().nullable(),
  graceEndsAt: z.string().nullable(),
  existingFiles: z.number().int().nonnegative(),
});

export const billingStatusSchema = z.looseObject({
  subscription: subViewSchema.nullable(),
  canManage: z.boolean(),
  invoices: z.array(invoiceViewSchema),
  billingEnabled: z.boolean(),
  entitlements: entitlementsSchema,
  privateS3: privateS3ViewSchema.nullable(),
  hasPaymentMethod: z.boolean().nullable(),
  invoiceYears: z.array(z.number()),
  grandfatheredFeatures: z
    .looseObject({
      customDomainLinks: z.number(),
      indexFileLinks: z.number(),
      notificationLinks: z.number(),
    })
    .nullable()
    .optional(),
  invoicesHasMore: z.boolean().optional(),
  invoicesNextCursor: z.string().nullable().optional(),
  invoiceLoadFailed: z.boolean().optional(),
  subscriptionLoadFailed: z.boolean().optional(),
});

export type CheckoutUrl = {
  url: string;
};

export type PortalUrl = {
  url: string;
};

export type PortalIntent = "payment" | "cancel" | "payment_method_update";

export type UpdatePlanOutcome = {
  success: true;
  paymentRequired: boolean;
  /** Downgrade or yearly->monthly switch scheduled for period end. */
  deferred?: boolean | undefined;
};

export type ContinuePlanOutcome = {
  success: true;
};

export type SeatQtyOutcome = {
  success: true;
  paymentRequired: boolean;
  extraSeatQty: number;
  seats: number;
  pendingUpdate: boolean;
};
