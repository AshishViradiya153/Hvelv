/** Community-safe preview contract: no Stripe SDK and no EE imports. */

import type { Currency } from "./data.js";

export type PlanUpdatePreview = {
  amountDue: number;
  currency: Currency;
  extraSeatQty: number;
  includedSeats: number;
  /** Change is scheduled for period end; no charge today. */
  deferred?: boolean | undefined;
  /** Live Stripe trial state at preview time (may be newer than the DB projection). */
  trialing?: boolean | undefined;
};
