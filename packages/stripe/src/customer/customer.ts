/* @license Enterprise */

import type Stripe from "stripe";

type CustomerInput = {
  organizationId: string;
  email: string;
  name?: string;
  idempotencyKey?: string;
};

export async function createCustomer(
  stripe: Stripe,
  input: CustomerInput,
): Promise<Stripe.Customer> {
  return stripe.customers.create(
    {
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
      metadata: {
        organizationId: input.organizationId,
      },
    },
    {
      idempotencyKey:
        input.idempotencyKey ?? `org-customer-${input.organizationId}`,
    },
  );
}
