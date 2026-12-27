/* @license Enterprise */

import type Stripe from "stripe";

import {
  INVOICE_STATUS_VALUES,
  type InvoiceStatus,
  type PlanKey,
} from "../catalog/data.js";
import { asPlanKey } from "../catalog/planKey.js";
import { refId } from "../subscription/paymentMethod.js";

export type CustomerInvoice = {
  id: string;
  created: number;
  status: InvoiceStatus | null;
  amountPaid: number;
  currency: string;
  hostedInvoiceUrl: string | null;
  planKey: PlanKey | null;
  subscriptionId: string | null;
};

export function invoiceSubId(invoice: Stripe.Invoice): string | null {
  const parentSub = invoice.parent?.subscription_details?.subscription;
  return refId(parentSub);
}

function getInvoicePlanKey(invoice: Stripe.Invoice): PlanKey | null {
  const parentMetadata = invoice.parent?.subscription_details?.metadata;
  const fromParent = asPlanKey(parentMetadata?.["planKey"]);
  if (fromParent) return fromParent;

  const parentSub = invoice.parent?.subscription_details?.subscription;
  if (typeof parentSub === "object") {
    const fromSub = asPlanKey(parentSub.metadata["planKey"]);
    if (fromSub) return fromSub;
  }

  return asPlanKey(invoice.metadata?.["planKey"]);
}

function isInvoiceStatus(value: string): value is InvoiceStatus {
  return (INVOICE_STATUS_VALUES as readonly string[]).includes(value);
}

function toInvoiceStatus(status: string | null): InvoiceStatus | null {
  return status !== null && isInvoiceStatus(status) ? status : null;
}

function toInvoice(invoice: Stripe.Invoice): CustomerInvoice {
  if (!invoice.id) {
    throw new Error("Stripe invoice is missing id");
  }

  return {
    id: invoice.id,
    created: invoice.created,
    status: toInvoiceStatus(invoice.status),
    amountPaid: invoice.amount_paid,
    currency: invoice.currency,
    hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
    planKey: getInvoicePlanKey(invoice),
    subscriptionId: invoiceSubId(invoice),
  };
}

export type InvoicePage = {
  invoices: CustomerInvoice[];
  hasMore: boolean;
  nextCursor: string | null;
};

/** One cursor page of a customer's invoices; never fan out over every page (100+ calls for a decade). */
export async function listInvoicesPage(
  stripe: Stripe,
  customerId: string,
  opts?: {
    year?: number | undefined;
    startingAfter?: string | undefined;
    limit?: number | undefined;
  },
): Promise<InvoicePage> {
  const response = await stripe.invoices.list({
    customer: customerId,
    limit: opts?.limit ?? 100,
    ...(opts?.startingAfter ? { starting_after: opts.startingAfter } : {}),
    ...(opts?.year
      ? {
          created: {
            gte: Math.floor(Date.UTC(opts.year, 0, 1) / 1000),
            lt: Math.floor(Date.UTC(opts.year + 1, 0, 1) / 1000),
          },
        }
      : {}),
  });
  const invoices = response.data.map(toInvoice);
  return {
    invoices,
    hasMore: response.has_more,
    nextCursor: response.has_more
      ? (response.data[response.data.length - 1]?.id ?? null)
      : null,
  };
}
