import {
  FEATURE_DATA,
  FEATURE_MIN_PLAN,
  PLAN_RANK,
  planAtLeast,
  type ComparisonFeature,
  type PlanKey,
} from "@hvelv/stripe/catalog";

/** Sub-features that stay readable on existing rooms/groups after a downgrade. */
const DATAROOM_READ_SUBFEATURES = new Set<ComparisonFeature["key"]>([
  "dataroomAnalytics",
  "dataroomViewerLog",
  "granularPermissions",
  "dualView",
]);
const GROUP_READ_SUBFEATURES = new Set<ComparisonFeature["key"]>([
  "groupLinks",
  "globalPermissions",
  "groupAnalytics",
]);

/** Boolean features included on `currentPlanKey` but absent on a lower `targetPlanKey`. */
export function computeLostFeatures(
  currentPlanKey: PlanKey | null | undefined,
  targetPlanKey: PlanKey,
): ComparisonFeature[] {
  if (
    !currentPlanKey ||
    PLAN_RANK[targetPlanKey] >= PLAN_RANK[currentPlanKey]
  ) {
    return [];
  }
  const dataroomsLost = !planAtLeast(targetPlanKey, FEATURE_MIN_PLAN.datarooms);
  const groupsLost = !planAtLeast(
    targetPlanKey,
    FEATURE_MIN_PLAN.dataroomGroups,
  );
  return FEATURE_DATA.flatMap((category) => category.features).filter(
    (feature) =>
      (feature.values[currentPlanKey] === 1 ||
        feature.values[currentPlanKey] === "Yes") &&
      (feature.values[targetPlanKey] === 0 ||
        feature.values[targetPlanKey] === "No") &&
      !(dataroomsLost && DATAROOM_READ_SUBFEATURES.has(feature.key)) &&
      !(groupsLost && GROUP_READ_SUBFEATURES.has(feature.key)),
  );
}
