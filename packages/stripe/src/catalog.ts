/** No Stripe SDK here, so AGPL builds can read pricing and gates. */

export {
  addonPriceForPriceId,
  asCurrency,
  catalogPriceForPriceId,
  CURRENCIES,
  INTERVALS,
  INVOICE_STATUS_VALUES,
  PLAN_KEYS,
  ADDON_KEYS,
  catalogStripeMode,
  getAddonCatalog,
  getAddonPriceId,
  getAddonProductId,
  getPlanCatalog,
  getTrialDays,
  TRIAL_DAYS_WITH_CARD,
  TRIAL_DAYS_WITHOUT_CARD,
  planKeyForPriceId,
  resolvePlanPriceIds,
} from "./catalog/data.js";
export type {
  AddonCatalog,
  AddonKey,
  AddonPriceRef,
  CatalogPriceRef,
  Currency,
  Interval,
  InvoiceStatus,
  PlanKey,
  StripeMode,
} from "./catalog/data.js";

export { MAX_EXTRA_SEATS } from "./catalog/limits.js";
export {
  ADDON_ENTITLEMENT_KEYS,
  FEATURE_MIN_PLAN,
} from "./catalog/entitlements.js";

export {
  PRIVATE_S3_PRICES,
  privateS3PriceAmount,
  privateS3PriceLabel,
  detectBillingCurrency,
  extraUserPriceAmount,
  extraUserPriceLabel,
  formatPlanPrice,
  formatStripeAmount,
  getDisplayedPrice,
  getAnnualTotalPrice,
  getMonthlyListPrice,
  onboardingPlans,
  getPlanByKey,
  PLAN_ORDER,
  PLAN_PRICES,
  PLAN_RANK,
  DOWNGRADE_PLAN_KEYS,
  isDowngradePlan,
  planAtLeast,
  plansAtLeast,
  subscribePlans,
  isPlanInProductPath,
  pathForPlan,
  recommendedPlanForPath,
  recommendedPlanForTrial,
  recommendedPlanForUpdate,
} from "./catalog/plans.js";
export type {
  BillingCurrency,
  BillingInterval,
  PlanDisplay,
} from "./catalog/plans.js";

export {
  FEATURE_DATA,
  FEATURE_TOOLTIPS,
  RECOMMENDED_COMPARISON_PLAN,
  type ComparisonFeature,
  type ComparisonFeatureKey,
} from "./catalog/planComparison.js";

export { asPlanKey } from "./catalog/planKey.js";
export type { PlanUpdatePreview } from "./catalog/planUpdatePreview.js";

export type { SyncStatus } from "./org/subscriptionStatus.js";

export {
  canUseOrg,
  createGate,
  isIncompleteStatus,
  isNoPlan,
  MAX_TRIAL_WORKSPACES_PER_USER,
  orgPlanLabel,
  type CreateGate,
  type OrganizationRow,
} from "./org/access.js";
