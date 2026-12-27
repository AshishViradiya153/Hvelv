import {
  getAddonPriceId,
  getPriceId,
  getTrialDays,
  type Currency,
  type Interval,
  type PlanKey,
} from "./data.js";

export type BillingCurrency = Currency;
export type BillingInterval = Interval;

interface PlanPrice {
  monthly: number;
  annualPerMonth: number;
}

export interface PlanDisplay {
  key: PlanKey;
  trialDays: number;
  trialDaysWithCard: number;
  prices: Record<Currency, PlanPrice>;
}

const DOCUMENT_PLAN_KEYS = [
  "personal",
  "pro",
] as const satisfies readonly PlanKey[];
const DATAROOM_PLAN_KEYS = [
  "business",
  "businessPlus",
  "advanced",
] as const satisfies readonly PlanKey[];
const ALL_PLAN_KEYS = [
  ...DOCUMENT_PLAN_KEYS,
  ...DATAROOM_PLAN_KEYS,
] as const satisfies readonly PlanKey[];

export const PLAN_ORDER: readonly PlanKey[] = ALL_PLAN_KEYS;

// Compile-time guard: every PlanKey must appear in ALL_PLAN_KEYS.
type _AllPlanKeysExhaustive =
  Exclude<PlanKey, (typeof ALL_PLAN_KEYS)[number]> extends never ? true : never;
const _allPlanKeysExhaustive: _AllPlanKeysExhaustive = true;
void _allPlanKeysExhaustive;

export const PLAN_RANK: Record<PlanKey, number> = ALL_PLAN_KEYS.reduce(
  (acc, key, index) => {
    acc[key] = index;
    return acc;
  },
  {} as Record<PlanKey, number>,
);

export function planAtLeast(
  planKey: PlanKey | null | undefined,
  min: PlanKey,
): boolean {
  if (planKey == null) return false;
  return PLAN_RANK[planKey] >= PLAN_RANK[min];
}

export function plansAtLeast(min: PlanKey): PlanKey[] {
  return ALL_PLAN_KEYS.filter((key) => PLAN_RANK[key] >= PLAN_RANK[min]);
}

/** Downgrade edges: switching into one of these schedules at period end. */
export const DOWNGRADE_PLAN_KEYS: Record<PlanKey, readonly PlanKey[]> =
  ALL_PLAN_KEYS.reduce(
    (acc, key) => {
      acc[key] = ALL_PLAN_KEYS.filter(
        (other) => PLAN_RANK[other] < PLAN_RANK[key],
      );
      return acc;
    },
    {} as Record<PlanKey, readonly PlanKey[]>,
  );

export function isDowngradePlan(from: PlanKey, to: PlanKey): boolean {
  return DOWNGRADE_PLAN_KEYS[from].includes(to);
}

const SUGGESTED_PLAN_WINDOW = 3;

export const PLAN_PRICES: Record<PlanKey, Record<Currency, PlanPrice>> = {
  personal: {
    usd: { monthly: 9, annualPerMonth: 7 },
    eur: { monthly: 9, annualPerMonth: 7 },
  },
  pro: {
    usd: { monthly: 20, annualPerMonth: 16 },
    eur: { monthly: 20, annualPerMonth: 16 },
  },
  business: {
    usd: { monthly: 32, annualPerMonth: 26 },
    eur: { monthly: 28, annualPerMonth: 22 },
  },
  businessPlus: {
    usd: { monthly: 63, annualPerMonth: 54 },
    eur: { monthly: 57, annualPerMonth: 48 },
  },
  advanced: {
    usd: { monthly: 115, annualPerMonth: 100 },
    eur: { monthly: 105, annualPerMonth: 90 },
  },
};

export const EXTRA_USER_PRICES: Record<PlanKey, Record<Currency, PlanPrice>> = {
  personal: {
    usd: { monthly: 9, annualPerMonth: 7 },
    eur: { monthly: 9, annualPerMonth: 7 },
  },
  pro: {
    usd: { monthly: 10, annualPerMonth: 8 },
    eur: { monthly: 10, annualPerMonth: 8 },
  },
  business: {
    usd: { monthly: 16, annualPerMonth: 13 },
    eur: { monthly: 14, annualPerMonth: 11 },
  },
  businessPlus: {
    usd: { monthly: 21, annualPerMonth: 18 },
    eur: { monthly: 19, annualPerMonth: 16 },
  },
  advanced: {
    usd: { monthly: 23, annualPerMonth: 20 },
    eur: { monthly: 21, annualPerMonth: 18 },
  },
};

function buildPlanDisplay(key: PlanKey): PlanDisplay {
  return {
    key,
    trialDays: getTrialDays(false),
    trialDaysWithCard: getTrialDays(true),
    prices: PLAN_PRICES[key],
  };
}

const PLAN_DISPLAY: Record<PlanKey, PlanDisplay> = {
  personal: buildPlanDisplay("personal"),
  pro: buildPlanDisplay("pro"),
  business: buildPlanDisplay("business"),
  businessPlus: buildPlanDisplay("businessPlus"),
  advanced: buildPlanDisplay("advanced"),
};

function planDisplayFor(key: PlanKey): PlanDisplay {
  // Widened to honor the runtime guard below for untyped JS callers.
  const display = PLAN_DISPLAY[key] as PlanDisplay | undefined;
  if (!display) {
    // PLAN_DISPLAY is a complete Record<PlanKey, PlanDisplay> by
    // construction; this guards the invariant at runtime instead of `!`.
    throw new Error(`Unknown plan key: ${key}`);
  }
  return display;
}

function plansForPath(productPath: "document" | "dataroom"): PlanDisplay[] {
  const keys =
    productPath === "document" ? DOCUMENT_PLAN_KEYS : DATAROOM_PLAN_KEYS;
  return keys.map((key) => planDisplayFor(key));
}

function getAllPlans(): PlanDisplay[] {
  return ALL_PLAN_KEYS.map((key) => planDisplayFor(key));
}

function suggestedTrialPlans(planKey: PlanKey): PlanDisplay[] {
  const index = ALL_PLAN_KEYS.indexOf(planKey);
  if (index === -1) return getAllPlans();

  const keys = ALL_PLAN_KEYS.slice(
    index,
    Math.min(index + SUGGESTED_PLAN_WINDOW, ALL_PLAN_KEYS.length),
  );
  return keys.map((key) => planDisplayFor(key));
}

export function subscribePlans(
  trialPlanKey: PlanKey,
  showAllPlans: boolean,
): PlanDisplay[] {
  return showAllPlans ? getAllPlans() : suggestedTrialPlans(trialPlanKey);
}

export function onboardingPlans(
  productPath: "document" | "dataroom",
  showAllPlans: boolean,
): PlanDisplay[] {
  return showAllPlans ? getAllPlans() : plansForPath(productPath);
}

export function getPlanByKey(key: PlanKey): PlanDisplay {
  return planDisplayFor(key);
}

export function pathForPlan(planKey: PlanKey): "document" | "dataroom" {
  return DOCUMENT_PLAN_KEYS.includes(
    planKey as (typeof DOCUMENT_PLAN_KEYS)[number],
  )
    ? "document"
    : "dataroom";
}

export function isPlanInProductPath(
  planKey: PlanKey,
  productPath: "document" | "dataroom",
): boolean {
  return pathForPlan(planKey) === productPath;
}

export function recommendedPlanForPath(
  productPath: "document" | "dataroom",
): PlanKey {
  return productPath === "document" ? "pro" : "businessPlus";
}

export function recommendedPlanForTrial(planKey: PlanKey): PlanKey {
  if (planKey === "personal") return "pro";
  return planKey;
}

export function recommendedPlanForUpdate(planKey: PlanKey): PlanKey {
  const index = ALL_PLAN_KEYS.indexOf(planKey);
  if (index === -1) return "pro";
  const last = ALL_PLAN_KEYS.at(-1);
  if (index >= ALL_PLAN_KEYS.length - 1) {
    return last ?? "pro";
  }
  return ALL_PLAN_KEYS[index + 1] ?? last ?? "pro";
}

export function formatPlanPrice(
  amount: number,
  currency: Currency,
  locale?: string,
): string {
  const formatter = new Intl.NumberFormat(
    locale ?? (currency === "eur" ? "de-DE" : "en-US"),
    {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    },
  );
  return formatter.format(amount);
}

export function formatStripeAmount(
  cents: number,
  currency: string,
  locale?: string,
): string {
  const code = currency.trim().toUpperCase();
  const safeCurrency = /^[A-Z]{3}$/.test(code) ? code : "USD";
  const formatter = new Intl.NumberFormat(
    locale ?? (safeCurrency === "EUR" ? "de-DE" : "en-US"),
    {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
  );
  return formatter.format(cents / 100);
}

/** Per-month extra-seat amount, or null when the plan has no sellable seat price. */
export function extraUserPriceAmount(
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
): number | null {
  if (!getPriceId({ planKey, currency, interval, kind: "extraUser" })) {
    return null;
  }
  const prices = EXTRA_USER_PRICES[planKey][currency];
  return interval === "year" ? prices.annualPerMonth : prices.monthly;
}

export function extraUserPriceLabel(
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
  locale?: string,
): string {
  const amount = extraUserPriceAmount(planKey, currency, interval);
  return amount == null ? "" : formatPlanPrice(amount, currency, locale);
}

export const PRIVATE_S3_PRICES: Record<
  Currency,
  { monthly: number; yearly: number }
> = {
  usd: { monthly: 19, yearly: 190 },
  eur: { monthly: 17, yearly: 170 },
};

export function privateS3PriceAmount(
  currency: Currency,
  interval: Interval,
): number | null {
  return getAddonPriceId({ addonKey: "privateS3", currency, interval })
    ? PRIVATE_S3_PRICES[currency][interval === "year" ? "yearly" : "monthly"]
    : null;
}

export function privateS3PriceLabel(
  currency: Currency,
  interval: Interval,
  locale?: string,
): string {
  const amount = privateS3PriceAmount(currency, interval);
  return amount == null ? "" : formatPlanPrice(amount, currency, locale);
}

export function getDisplayedPrice(
  plan: PlanDisplay,
  currency: Currency,
  interval: Interval,
): number {
  const prices = plan.prices[currency];
  return interval === "year" ? prices.annualPerMonth : prices.monthly;
}

export function getMonthlyListPrice(
  plan: PlanDisplay,
  currency: Currency,
): number {
  return plan.prices[currency].monthly;
}

export function getAnnualTotalPrice(
  plan: PlanDisplay,
  currency: Currency,
): number {
  return plan.prices[currency].annualPerMonth * 12;
}

export function detectBillingCurrency(): Currency {
  if (typeof navigator === "undefined") return "usd";
  const locale = navigator.language.toLowerCase();
  const eurLocales = [
    "de",
    "fr",
    "es",
    "it",
    "nl",
    "pt",
    "pl",
    "fi",
    "sv",
    "da",
    "no",
    "cs",
    "sk",
    "hu",
    "ro",
    "bg",
    "hr",
    "sl",
    "et",
    "lv",
    "lt",
    "el",
    "mt",
    "ga",
    "eu",
  ];
  const [language, region] = locale.split("-");
  // A region is authoritative: "pt-BR" and "de-CH" are not eurozone locales.
  if (region) {
    const eurozoneRegions = [
      "at",
      "be",
      "cy",
      "ee",
      "fi",
      "fr",
      "de",
      "gr",
      "hr",
      "ie",
      "it",
      "lv",
      "lt",
      "lu",
      "me",
      "mt",
      "nl",
      "pt",
      "sk",
      "si",
      "es",
    ];
    return eurozoneRegions.includes(region) ? "eur" : "usd";
  }
  return eurLocales.includes(language ?? "") ? "eur" : "usd";
}
