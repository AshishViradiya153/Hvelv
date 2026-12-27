export { billingStatusSchema } from "./shared/types";
export type { BillingStatus } from "./shared/types";

export {
  BillingCurrencyToggle,
  BillingPeriodToggle,
  usePlanLabels,
  PlanListToggle,
  PlansPicker,
  usePlanMsgs,
} from "./components/plans";
export { useAdvancedGate } from "./hooks/useAdvancedGate";
export { lockIcon, featureToggle } from "./hooks/advancedGateToggle";
export { PowerIcon } from "./hooks/powerIcon";
export type { AdvancedGate } from "./hooks/useAdvancedGate";
export type { FeatureLock } from "./hooks/advancedGateToggle";
export {
  usePlanResourceGate,
  useDocCapGate,
  useFolderGate,
  useRoomCapGate,
} from "./hooks/usePlanResourceGate";
export type { FolderGate } from "./hooks/usePlanResourceGate";
export {
  usePlanFileGate,
  useAttachPlanFileGate,
} from "./hooks/usePlanFileGate";

export { PLAN_TEXT_LINK_STYLES } from "./shared/plans/planUi.ts";
export { canManageBilling } from "./shared/billingPermission.ts";

export { UpgradeDialogSlot } from "./components/UpgradeDialogSlot";
export type { TrialSelectKind } from "./components/plans/PlanCard";

export { clearOnboard } from "./shared/plans/planUi";
export type { CardPick } from "./shared/subscriptions/card/cardPick";
export { isTransientCardError } from "./shared/subscriptions/card/cardRetry.ts";
export { atCapacity } from "./shared/plans/planUi";
export {
  allPlanExtensions,
  planExtensions,
  intersectExtensions,
  isFileAllowedByExtensions,
  setupPlanFileGate,
  type PlanFileMsgs,
} from "./shared/plans/planFileTypes";
export { maxUploadBytes } from "./shared/plans/resourceLimits";
export { recommendedPlanForVersionCap } from "./shared/plans/planUi";
export { versionsPerFileLimit } from "./shared/plans/planUi";
export {
  clampLinkFeatures,
  linkDomainFeature,
  linkFeatClampActive,
  linkFeatClampPatch,
  type ClampOptions,
} from "./shared/plans/planUi";
export { isTrialEnded } from "./shared/subscriptions/subscriptionView";
export { isTrialing } from "./shared/subscriptions/subscriptionView";
export { trialNeedsCard } from "./shared/subscriptions/subscriptionView";

export { CardDialog } from "./components/CardDialog";
export { isBillingPath, isOrgAccessDenied } from "./shared/access";
export {
  clampOnboardingStep,
  COMPACT_PICKER,
  gridCols,
  ONBOARD_KEY,
  onboardingSteps,
  onboardingView,
  pickerKey,
  planPickerCount,
} from "./shared/plans/planUi";

export { type PlanFeature, upgradePlanMsg } from "./shared/plans/planUi";

export { CheckoutUpgradeDialog } from "./components/CheckoutUpgradeDialog";
export { BillingPageClient } from "./components/settings/BillingPageClient";
export { TrialCountdownBanner } from "./components/TrialCountdownBanner";
export {
  PrivateS3Section,
  usePrivateS3Billing,
} from "./components/settings/PrivateS3Section";
export { canStartTrial, needsPaymentMethodForAccess } from "./shared/access";
export { docCountScope, documentUploadScope } from "./shared/plans/planUi";
export {
  documentLimitMessage,
  type DocumentLimitScope,
  documentPlanRequiredMessage,
  planLimits,
} from "./shared/plans/resourceLimits";
export { computeTargetExtraSeats } from "./shared/subscriptions/seatTarget";
