import type { Currency, Interval } from "@hvelv/stripe/catalog";

export type CardSetupPriceRef = {
  planKey: string;
  kind: "plan" | "extraUser";
  interval: Interval;
  currency: Currency;
};

export type CardSetupIdentity = {
  organizationId: string;
  planKey: string;
  interval: Interval;
  currency: Currency;
};

/** A pending setup is reusable only when it was created for the exact same price. */
export function cardSetupPriceMatches(
  ref: CardSetupPriceRef | null,
  input: CardSetupIdentity,
): boolean {
  return (
    ref !== null &&
    ref.kind === "plan" &&
    ref.planKey === input.planKey &&
    ref.interval === input.interval &&
    ref.currency === input.currency
  );
}
