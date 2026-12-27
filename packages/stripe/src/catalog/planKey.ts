/** Community-safe plan-key parsing: no Stripe SDK and no EE-only imports. */

import { PLAN_KEYS, type PlanKey } from "./data.js";

export function asPlanKey(value: string | null | undefined): PlanKey | null {
  return PLAN_KEYS.includes(value as PlanKey) ? (value as PlanKey) : null;
}
