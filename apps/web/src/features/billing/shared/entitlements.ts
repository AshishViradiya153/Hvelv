import {
  ADDON_ENTITLEMENT_KEYS,
  FEATURE_MIN_PLAN,
  PLAN_RANK,
  type PlanKey,
} from "@hvelv/stripe/catalog";

export { FEATURE_MIN_PLAN };

export type PlanFeature = keyof typeof FEATURE_MIN_PLAN;

/** Read-only grace after the add-on ends. */
export const PRIVATE_S3_GRACE_DAYS = 90;
export type AddonEntitlementKey = (typeof ADDON_ENTITLEMENT_KEYS)[number];
export type EntitlementKey = PlanFeature | AddonEntitlementKey;
export type Entitlements = Record<EntitlementKey, boolean>;

/** Boolean feature gates are keyed by Stripe Entitlement lookup keys. */
export const ENTITLEMENT_KEYS = [
  ...Object.keys(FEATURE_MIN_PLAN),
  ...ADDON_ENTITLEMENT_KEYS,
] as EntitlementKey[];

export function emptyEntitlements(enabled: boolean): Entitlements {
  return Object.fromEntries(
    ENTITLEMENT_KEYS.map((key) => [key, enabled]),
  ) as Entitlements;
}

export function isEntitlementKey(value: string): value is EntitlementKey {
  return (ENTITLEMENT_KEYS as readonly string[]).includes(value);
}

export function toEntitlementRows(
  activeLookupKeys: readonly string[],
): Array<{ key: EntitlementKey; value: boolean }> {
  const active = new Set(activeLookupKeys);
  return ENTITLEMENT_KEYS.map((key) => ({
    key,
    value: active.has(key),
  }));
}

/** Trial entitlements derived from the plan. */
export function planEntitlements(
  planKey: PlanKey | null,
  hasPrivateS3 = false,
): Entitlements {
  const values = emptyEntitlements(false);
  if (planKey) {
    for (const [feature, minPlan] of Object.entries(FEATURE_MIN_PLAN)) {
      if (PLAN_RANK[planKey] >= PLAN_RANK[minPlan]) {
        values[feature as PlanFeature] = true;
      }
    }
  }
  values.privateS3 = hasPrivateS3;
  return values;
}
