/* @license Enterprise */

import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type { PlanUpdatePreview } from "@hvelv/stripe";

import type {
  CheckoutUrl,
  ContinuePlanOutcome,
  PlanSelection,
  PortalIntent,
  PrivateS3MutationOutcome,
  PrivateS3Preview,
  SeatQtyOutcome,
  UpdatePlanOutcome,
} from "@/features/billing/shared/types";
import { ApiRequestError, toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

const urlSchema = z.object({ url: z.string().min(1) });
const cardSessionSchema = z
  .object({
    clientSecret: z.string().min(1),
    subscriptionId: z.string().min(1),
    intentType: z.enum(["setup", "payment"]),
    mode: z.enum(["setup", "subscription"]),
    amount: z.number().int().nonnegative(),
  })
  .refine(
    (session) =>
      (session.intentType === "setup") === (session.mode === "setup"),
  );
export type CardSession = z.infer<typeof cardSessionSchema>;
const addSeatSchema = z.object({
  success: z.literal(true),
  paymentRequired: z.boolean(),
  extraSeatQty: z.number().int().nonnegative(),
  seats: z.number().int().nonnegative(),
  pendingUpdate: z.boolean(),
});
const continueSchema = z.object({ success: z.literal(true) });
const syncSchema = z.object({ synced: z.boolean() });
const releaseScheduleSchema = z.object({ released: z.boolean() });
const updatePlanSchema = z.object({
  success: z.literal(true),
  paymentRequired: z.boolean(),
  deferred: z.boolean().optional(),
});
const previewSchema = z.object({
  amountDue: z.number(),
  currency: z.enum(["usd", "eur"]),
  extraSeatQty: z.number().int().nonnegative(),
  includedSeats: z.number().int().nonnegative(),
  deferred: z.boolean().optional(),
  trialing: z.boolean().optional(),
});
const privateS3PreviewSchema = z.object({
  amountDue: z.number(),
  currency: z.enum(["usd", "eur"]),
  interval: z.enum(["month", "year"]),
  priceId: z.string().min(1),
});
const privateS3MutationSchema = z.object({
  success: z.literal(true),
  state: z.enum([
    "locked",
    "active",
    "cancel_at_period_end",
    "past_due",
    "expired_read_only",
    "disconnected",
  ]),
  paymentRequired: z.boolean(),
});

/** Per-click key for mutating billing requests; never replayed across attempts. */
function freshBillingKey(action: string): string {
  return `web-${action}-${globalThis.crypto.randomUUID()}`;
}

async function readJson<T>(
  response: Response,
  schema: z.ZodType<T>,
  fallback: string,
): Promise<T> {
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error(fallback);
  return parsed.data;
}

async function readApiError(
  response: Response,
  fallback: string,
): Promise<ApiRequestError> {
  return toRequestError(response, fallback);
}

const CANCEL_SCHEDULED_MESSAGE = msg`Could not cancel the scheduled change`;
const SYNC_MESSAGE = msg`Could not sync billing from Stripe`;
const PORTAL_MESSAGE = msg`Could not open billing portal`;
const CHECKOUT_MESSAGE = msg`Could not start checkout`;
const CARD_SESSION_MESSAGE = msg`Could not prepare the card payment`;
const ADD_SEAT_MESSAGE = msg`Could not add seat`;
const CHANGE_SEATS_MESSAGE = msg`Could not change seats`;
const CONTINUE_MESSAGE = msg`Could not continue plan`;
const UPDATE_PLAN_MESSAGE = msg`Could not update plan`;
const PREVIEW_MESSAGE = msg`Could not preview plan update`;
const PRIVATE_S3_PREVIEW_MESSAGE = msg`Could not preview Private S3 storage pricing`;
const PRIVATE_S3_ADD_MESSAGE = msg`Could not add Private S3 storage`;
const PRIVATE_S3_CANCEL_MESSAGE = msg`Could not cancel Private S3 storage`;

export type CancelSwitchDimension = "plan" | "interval" | "all";

export async function releaseScheduledPlan(
  translate: MsgTr,
  dimension: CancelSwitchDimension = "all",
): Promise<boolean> {
  const fallback = translate(CANCEL_SCHEDULED_MESSAGE);
  const response = await orgFetch("/api/billing/schedule", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("release-schedule"),
    },
    body: JSON.stringify({ dimension }),
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }
  const data = await readJson(response, releaseScheduleSchema, fallback);
  return data.released;
}

export async function syncBillingFromStripe(
  translate: MsgTr,
): Promise<boolean> {
  const fallback = translate(SYNC_MESSAGE);
  const response = await orgFetch("/api/billing/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("sync"),
    },
    body: "{}",
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }
  const data = await readJson(response, syncSchema, fallback);
  return data.synced;
}

export async function fetchPortalUrl(
  translate: MsgTr,
  intent: PortalIntent = "payment",
): Promise<string> {
  const fallback = translate(PORTAL_MESSAGE);
  const response = await orgFetch("/api/billing/portal", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("portal"),
    },
    body: JSON.stringify({ intent }),
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  const data = await readJson(response, urlSchema, fallback);
  return data.url;
}

export async function postCheckout(
  selection: PlanSelection,
  translate: MsgTr,
): Promise<CheckoutUrl> {
  const fallback = translate(CHECKOUT_MESSAGE);
  const response = await orgFetch("/api/billing/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("checkout"),
    },
    body: JSON.stringify(selection),
  });

  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, urlSchema, fallback);
}

export async function fetchCardSession(
  selection: {
    organizationId: string;
    planKey: PlanSelection["planKey"];
    interval: PlanSelection["interval"];
    currency: PlanSelection["currency"];
  },
  translate: MsgTr,
): Promise<CardSession> {
  const fallback = translate(CARD_SESSION_MESSAGE);
  const { organizationId, ...plan } = selection;
  const response = await orgFetch(
    `/api/billing/card-trial-session?organizationId=${encodeURIComponent(organizationId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": freshBillingKey("card-trial-session"),
      },
      body: JSON.stringify(plan),
    },
  );
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, cardSessionSchema, fallback);
}

export async function postAddSeat(
  extraSeatQty: number,
  translate: MsgTr,
): Promise<SeatQtyOutcome> {
  const fallback = translate(ADD_SEAT_MESSAGE);
  const response = await orgFetch("/api/billing/add-seat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("add-seat"),
    },
    body: JSON.stringify({ extraSeatQty }),
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, addSeatSchema, fallback);
}

export async function postReduceSeats(
  extraSeatQty: number,
  translate: MsgTr,
): Promise<SeatQtyOutcome> {
  const fallback = translate(CHANGE_SEATS_MESSAGE);
  const response = await orgFetch("/api/billing/reduce-seats", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("reduce-seats"),
    },
    body: JSON.stringify({ extraSeatQty }),
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, addSeatSchema, fallback);
}

export async function postContinuePlan(
  translate: MsgTr,
): Promise<ContinuePlanOutcome> {
  const fallback = translate(CONTINUE_MESSAGE);
  const response = await orgFetch("/api/billing/continue", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("continue"),
    },
  });
  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, continueSchema, fallback);
}

export async function postPlanUpdate(
  selection: PlanSelection,
  translate: MsgTr,
): Promise<UpdatePlanOutcome> {
  const fallback = translate(UPDATE_PLAN_MESSAGE);
  const response = await orgFetch("/api/billing/update-plan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("update-plan"),
    },
    body: JSON.stringify(selection),
  });

  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, updatePlanSchema, fallback);
}

export async function fetchPlanPreview(
  selection: PlanSelection,
  translate: MsgTr,
  init?: { signal?: AbortSignal | undefined },
): Promise<PlanUpdatePreview> {
  const fallback = translate(PREVIEW_MESSAGE);
  const response = await orgFetch("/api/billing/preview-plan-update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(selection),
    signal: init?.signal,
  });

  if (!response.ok) {
    throw await readApiError(response, fallback);
  }

  return readJson(response, previewSchema, fallback);
}

export async function fetchPrivateS3Preview(
  selection: { currency: "usd" | "eur"; interval: "month" | "year" },
  translate: MsgTr,
): Promise<PrivateS3Preview> {
  const fallback = translate(PRIVATE_S3_PREVIEW_MESSAGE);
  const response = await orgFetch("/api/billing/private-s3/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(selection),
  });
  if (!response.ok) throw await readApiError(response, fallback);
  return readJson(response, privateS3PreviewSchema, fallback);
}

export async function postPrivateS3Add(
  selection: { currency: "usd" | "eur"; interval: "month" | "year" },
  translate: MsgTr,
): Promise<PrivateS3MutationOutcome> {
  const fallback = translate(PRIVATE_S3_ADD_MESSAGE);
  const response = await orgFetch("/api/billing/private-s3", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("private-s3-add"),
    },
    body: JSON.stringify(selection),
  });
  if (!response.ok) throw await readApiError(response, fallback);
  return readJson(response, privateS3MutationSchema, fallback);
}

export async function postPrivateS3Cancel(
  translate: MsgTr,
): Promise<PrivateS3MutationOutcome> {
  const fallback = translate(PRIVATE_S3_CANCEL_MESSAGE);
  const response = await orgFetch("/api/billing/private-s3/cancel", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": freshBillingKey("private-s3-cancel"),
    },
    body: "{}",
  });
  if (!response.ok) throw await readApiError(response, fallback);
  return readJson(response, privateS3MutationSchema, fallback);
}
