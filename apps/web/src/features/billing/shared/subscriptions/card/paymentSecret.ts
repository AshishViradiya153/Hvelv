/* @license Enterprise */

type PaymentIntentType = "setup" | "payment";

export type SubscriptionPaymentAction = {
  clientSecret: string;
  paymentIntentType: PaymentIntentType;
};

/** Structural slice of a Stripe subscription with payment expands applied. */
export type SubscriptionForPaymentAction = {
  pending_setup_intent?:
    | {
        client_secret?: string | null | undefined;
        status?: string | null | undefined;
      }
    | string
    | null
    | undefined;
  latest_invoice?:
    | {
        status?: string | null | undefined;
        customer?: string | { id: string } | null | undefined;
        confirmation_secret?:
          { client_secret?: string | null | undefined } | null | undefined;
      }
    | string
    | null
    | undefined;
};

function nonEmptySecret(value: string | null | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Resumable-action lookup: requires an open invoice owned by this customer. */
export function findSubscriptionClientSecret(
  subscription: SubscriptionForPaymentAction,
  expectedCustomerId: string,
): SubscriptionPaymentAction | null {
  const setupIntent = subscription.pending_setup_intent;
  if (
    setupIntent &&
    typeof setupIntent === "object" &&
    setupIntent.status !== "succeeded" &&
    setupIntent.status !== "canceled"
  ) {
    const clientSecret = nonEmptySecret(setupIntent.client_secret);
    if (clientSecret) {
      return { clientSecret, paymentIntentType: "setup" };
    }
  }

  const invoice = subscription.latest_invoice;
  if (invoice && typeof invoice === "object") {
    const clientSecret = nonEmptySecret(
      invoice.confirmation_secret?.client_secret,
    );
    if (!clientSecret) return null;
    if (invoice.status !== "open") return null;
    const customerId =
      typeof invoice.customer === "string"
        ? invoice.customer
        : (invoice.customer?.id ?? null);
    if (customerId !== expectedCustomerId) return null;
    return { clientSecret, paymentIntentType: "payment" };
  }

  return null;
}
