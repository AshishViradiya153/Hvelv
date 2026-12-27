/* @license Enterprise */

import "server-only";

import {
  asPlanKey,
  listInvoicesPage,
  type CustomerInvoice,
} from "@hvelv/stripe";

import type { InvoiceView } from "@/features/billing/server/types";

import { getStripeClient } from "./client";

export type InvoiceListResult = {
  invoices: InvoiceView[];
  hasMore: boolean;
  nextCursor: string | null;
};

function toInvoiceView(invoice: CustomerInvoice): InvoiceView {
  return {
    id: invoice.id,
    created: new Date(invoice.created * 1000).toISOString(),
    planKey: asPlanKey(invoice.planKey),
    status: invoice.status ?? "unknown",
    amountPaid: invoice.amountPaid,
    currency: invoice.currency,
    hostedInvoiceUrl: invoice.hostedInvoiceUrl,
  };
}

/** One year-filtered cursor page; never walks the customer's whole history. */
export async function listInvoices(
  customerId: string,
  opts: { year: number; cursor?: string | undefined },
): Promise<InvoiceListResult> {
  const stripe = getStripeClient();
  const page = await listInvoicesPage(stripe, customerId, {
    year: opts.year,
    ...(opts.cursor ? { startingAfter: opts.cursor } : {}),
  });
  return {
    invoices: page.invoices.map(toInvoiceView),
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
  };
}

/** Distinct years from the newest page only; the caller always merges in the selected year. */
export async function listInvoiceYears(customerId: string): Promise<number[]> {
  const stripe = getStripeClient();
  const page = await listInvoicesPage(stripe, customerId);
  const years = new Set<number>();
  for (const invoice of page.invoices) {
    years.add(new Date(invoice.created * 1000).getUTCFullYear());
  }
  return [...years].sort((a, b) => b - a);
}
