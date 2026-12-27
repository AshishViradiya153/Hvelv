import "server-only";

import { db } from "@hvelv/db";
import { BillingCustomer } from "@hvelv/db/schema";

/** Best-effort local projection of card presence; webhooks remain authoritative. */
export async function persistPaymentMethod(input: {
  organizationId: string;
  stripeCustomerId: string;
  hasPaymentMethod: boolean;
}): Promise<void> {
  try {
    await db
      .insert(BillingCustomer)
      .values({
        organizationId: input.organizationId,
        stripeCustomerId: input.stripeCustomerId,
        hasPaymentMethod: input.hasPaymentMethod,
      })
      .onConflictDoUpdate({
        target: BillingCustomer.organizationId,
        set: {
          stripeCustomerId: input.stripeCustomerId,
          hasPaymentMethod: input.hasPaymentMethod,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.warn("[billing] failed to persist payment method state", {
      organizationId: input.organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
