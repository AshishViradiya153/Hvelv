import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { FEATURE_MIN_PLAN, type PlanFeature } from "./entitlements.ts";

/** Display names for plan keys; upgrade hints derive from FEATURE_MIN_PLAN. */
export const PLAN_NAME_MSGS: Record<PlanKey, MessageDescriptor> = {
  personal: msg`Personal`,
  pro: msg`Pro`,
  business: msg`Business`,
  businessPlus: msg`Business+`,
  advanced: msg`Advanced`,
};

/** Plan a locked feature recommends, resolved from the minimum-plan map. */
export function upgradePlanMsg(feature: PlanFeature): MessageDescriptor {
  return PLAN_NAME_MSGS[FEATURE_MIN_PLAN[feature]];
}
