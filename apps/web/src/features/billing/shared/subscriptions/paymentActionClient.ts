/* @license Enterprise */

import { z } from "zod";

import { SUB_STATUS_VALUES, type SubStatus } from "@hvelv/db/enums";

import { orgFetch } from "@/lib/fetcher";

import type { SubscriptionPaymentAction } from "./card/paymentSecret.js";

const responseSchema = z.object({
  action: z
    .object({
      clientSecret: z.string().min(1),
      paymentIntentType: z.enum(["setup", "payment"]),
    })
    .nullable(),
});

const accessStatusSchema = z.object({
  subscription: z.object({ status: z.enum(SUB_STATUS_VALUES) }).nullable(),
});

/** Reads the current org's resumable payment action; null means nothing to complete. */
export async function fetchPaymentAction(): Promise<SubscriptionPaymentAction | null> {
  const response = await orgFetch("/api/billing/payment-action");
  if (!response.ok) {
    throw new Error(`Payment action lookup failed (${response.status})`);
  }
  return responseSchema.parse(await response.json()).action;
}

/** One-shot billing access status read for recovery polling; null when unknown. */
export async function fetchBillingAccessStatus(): Promise<SubStatus | null> {
  const response = await orgFetch("/api/billing?fields=access");
  if (!response.ok) {
    throw new Error(`Billing status lookup failed (${response.status})`);
  }
  return (
    accessStatusSchema.parse(await response.json()).subscription?.status ?? null
  );
}
