import catalog from "./catalog.json" with { type: "json" };

export const PLAN_KEYS = [
  "personal",
  "pro",
  "business",
  "businessPlus",
  "advanced",
] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export const CURRENCIES = ["usd", "eur"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const INTERVALS = ["month", "year"] as const;

export const INVOICE_STATUS_VALUES = [
  "draft",
  "open",
  "paid",
  "uncollectible",
  "void",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUS_VALUES)[number];
export type Interval = (typeof INTERVALS)[number];

/** Standalone paid add-ons, available on every plan. */
export const ADDON_KEYS = ["privateS3"] as const;
export type AddonKey = (typeof ADDON_KEYS)[number];

export function asCurrency(value: string | null | undefined): Currency {
  if (value == null || value === "") return "usd";
  const normalized = value.toLowerCase();
  if (normalized === "eur" || normalized === "usd") return normalized;
  // Never silently misclassify: a GBP (or garbage) currency synced as USD
  // would grant wrong entitlements behind matching normalized guards.
  throw new Error(`Unsupported subscription currency: ${value}`);
}
type PriceKind = "plan" | "extraUser";

type PlanPrices = Partial<
  Record<
    Currency,
    Partial<Record<Interval, Partial<Record<PriceKind, string | null>>>>
  >
>;

type PlanCatalog = {
  includedSeats: number;
  products: { plan: string; extraUser: string };
  prices: PlanPrices;
};

export type AddonCatalog = {
  product: string;
  prices: Record<Currency, Record<Interval, string | null>>;
};

type StripeCatalog = {
  stripeMode: "test" | "live";
  fetchedAt: string;
  plans: Record<PlanKey, PlanCatalog>;
  addons: Record<AddonKey, AddonCatalog>;
  missing: string[];
};

function parseStripeCatalog(raw: unknown): StripeCatalog {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Stripe catalog is not an object");
  }
  const record = raw as Record<string, unknown>;
  if (record["stripeMode"] !== "test" && record["stripeMode"] !== "live") {
    throw new Error("Stripe catalog has invalid stripeMode");
  }
  if (typeof record["fetchedAt"] !== "string") {
    throw new Error("Stripe catalog has invalid fetchedAt");
  }
  if (!Array.isArray(record["missing"])) {
    throw new Error("Stripe catalog has invalid missing list");
  }
  const plans = record["plans"];
  if (typeof plans !== "object" || plans === null) {
    throw new Error("Stripe catalog has invalid plans");
  }
  const addons = record["addons"];
  if (typeof addons !== "object" || addons === null) {
    throw new Error("Stripe catalog has invalid addons");
  }
  for (const addonKey of ADDON_KEYS) {
    const addon = (addons as Record<string, unknown>)[addonKey];
    if (
      typeof addon !== "object" ||
      addon === null ||
      typeof (addon as Record<string, unknown>)["product"] !== "string" ||
      typeof (addon as Record<string, unknown>)["prices"] !== "object" ||
      (addon as Record<string, unknown>)["prices"] === null
    ) {
      throw new Error(`Stripe catalog is missing addon ${addonKey}`);
    }
  }
  for (const planKey of PLAN_KEYS) {
    const plan = (plans as Record<string, unknown>)[planKey];
    if (typeof plan !== "object" || plan === null) {
      throw new Error(`Stripe catalog is missing plan ${planKey}`);
    }
    const planRecord = plan as Record<string, unknown>;
    if (typeof planRecord["includedSeats"] !== "number") {
      throw new Error(
        `Stripe catalog plan ${planKey} has invalid includedSeats`,
      );
    }
    const products = planRecord["products"];
    if (
      typeof products !== "object" ||
      products === null ||
      typeof (products as Record<string, unknown>)["plan"] !== "string" ||
      typeof (products as Record<string, unknown>)["extraUser"] !== "string"
    ) {
      throw new Error(`Stripe catalog plan ${planKey} has invalid products`);
    }
    if (
      typeof planRecord["prices"] !== "object" ||
      planRecord["prices"] === null
    ) {
      throw new Error(`Stripe catalog plan ${planKey} has invalid prices`);
    }
  }
  return raw as StripeCatalog;
}

const STRIPE_CATALOG = parseStripeCatalog(catalog);

export type StripeMode = StripeCatalog["stripeMode"];

export const catalogStripeMode: StripeMode = STRIPE_CATALOG.stripeMode;

/** Reverse-lookup a plan from the price actually on the subscription. */
export function planKeyForPriceId(
  priceId: string,
  currency: Currency,
  interval: Interval,
): PlanKey | null {
  for (const planKey of PLAN_KEYS) {
    if (getPriceId({ planKey, currency, interval, kind: "plan" }) === priceId) {
      return planKey;
    }
  }
  return null;
}

export function getPlanCatalog(planKey: PlanKey): PlanCatalog {
  return STRIPE_CATALOG.plans[planKey];
}

export type CatalogPriceRef = {
  planKey: PlanKey;
  currency: Currency;
  interval: Interval;
  kind: PriceKind;
};

const PRICE_KINDS: readonly PriceKind[] = ["plan", "extraUser"];

/** Any-currency price → plan tuple; null for legacy prices. */
export function catalogPriceForPriceId(
  priceId: string,
): CatalogPriceRef | null {
  for (const planKey of PLAN_KEYS) {
    for (const currency of CURRENCIES) {
      for (const interval of INTERVALS) {
        for (const kind of PRICE_KINDS) {
          if (getPriceId({ planKey, currency, interval, kind }) === priceId) {
            return { planKey, currency, interval, kind };
          }
        }
      }
    }
  }
  return null;
}

const PRICE_ID_RE = /^price_[A-Za-z0-9_]+$/;
const reportedMalformed = new Set<string>();

export function getPriceId({
  planKey,
  currency,
  interval,
  kind,
}: {
  planKey: PlanKey;
  currency: Currency;
  interval: Interval;
  kind: PriceKind;
}): string | undefined {
  const key = `${planKey}:${currency}:${interval}:${kind}`;
  const priceId =
    STRIPE_CATALOG.plans[planKey].prices[currency]?.[interval]?.[kind];
  if (priceId && !PRICE_ID_RE.test(priceId)) {
    if (!reportedMalformed.has(key)) {
      reportedMalformed.add(key);
      console.error(
        `[stripe] Malformed price ID for ${key} — catalog out of sync; treating as unavailable.`,
      );
    }
    return undefined;
  }
  return priceId ?? undefined;
}

export function getAddonCatalog(addonKey: AddonKey): AddonCatalog {
  return STRIPE_CATALOG.addons[addonKey];
}

export function getAddonProductId(addonKey: AddonKey): string {
  return getAddonCatalog(addonKey).product;
}

export type AddonPriceRef = {
  addonKey: AddonKey;
  currency: Currency;
  interval: Interval;
};

/** Reverse-lookup an add-on price; null for plan/seat or legacy prices. */
export function addonPriceForPriceId(priceId: string): AddonPriceRef | null {
  for (const addonKey of ADDON_KEYS) {
    const prices = getAddonCatalog(addonKey).prices;
    for (const currency of CURRENCIES) {
      for (const interval of INTERVALS) {
        if (prices[currency][interval] === priceId) {
          return { addonKey, currency, interval };
        }
      }
    }
  }
  return null;
}

export function getAddonPriceId({
  addonKey,
  currency,
  interval,
}: {
  addonKey: AddonKey;
  currency: Currency;
  interval: Interval;
}): string | undefined {
  const priceId = getAddonCatalog(addonKey).prices[currency][interval];
  if (priceId && !PRICE_ID_RE.test(priceId)) {
    console.error(
      `[stripe] Malformed addon price ID for ${addonKey}:${currency}:${interval} — catalog out of sync; treating as unavailable.`,
    );
    return undefined;
  }
  return priceId ?? undefined;
}

type PlanPriceIds = {
  planPriceId: string;
  seatPriceId: string | null;
};

export function resolvePlanPriceIds(
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
  extraSeatQty: number,
): PlanPriceIds | null {
  const planPriceId = getPriceId({
    planKey,
    currency,
    interval,
    kind: "plan",
  });
  if (!planPriceId) return null;

  const seatPriceId =
    getPriceId({
      planKey,
      currency,
      interval,
      kind: "extraUser",
    }) ?? null;

  if (extraSeatQty > 0 && !seatPriceId) return null;

  return { planPriceId, seatPriceId };
}

/** With-card trial length; a saved card drives conversion, not the plan. */
export const TRIAL_DAYS_WITH_CARD = 30;

/** No-card trial length for every plan. */
export const TRIAL_DAYS_WITHOUT_CARD = 10;

export function getTrialDays(withCard: boolean): number {
  return withCard ? TRIAL_DAYS_WITH_CARD : TRIAL_DAYS_WITHOUT_CARD;
}
