import type { Currency, Interval, PlanKey } from "@hvelv/stripe/catalog";

export type CardPick = {
  planKey: PlanKey;
  productPath: "document" | "dataroom";
  interval: Interval;
  currency: Currency;
};
