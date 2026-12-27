import {
  FEATURE_DATA,
  FEATURE_TOOLTIPS,
  PLAN_ORDER,
  type ComparisonFeature,
} from "@hvelv/stripe/catalog";

export type ComparisonCategory = (typeof FEATURE_DATA)[number];

/** Whether a row differs between any two compared plans. */
export function isDifferentAcrossPlans(
  feature: ComparisonFeature,
  plans: readonly (typeof PLAN_ORDER)[number][] = PLAN_ORDER,
): boolean {
  const baselinePlan = plans[0];
  if (!baselinePlan) return false;
  const first = feature.values[baselinePlan];
  return plans.some((plan) => feature.values[plan] !== first);
}

/** Filter comparison rows by "differences only" and a localized search query. */
export function filterComparisonCategories({
  differencesOnly,
  searchQuery,
  translateFeature = (text: string) => text,
  translateTooltip = (text: string) => text,
}: {
  differencesOnly: boolean;
  searchQuery: string;
  translateFeature?: ((text: string) => string) | undefined;
  translateTooltip?: ((text: string) => string) | undefined;
}): ComparisonCategory[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return FEATURE_DATA.map((category) => ({
    ...category,
    features: category.features.filter((feature) => {
      if (differencesOnly && !isDifferentAcrossPlans(feature)) return false;
      if (!normalizedQuery) return true;
      const tooltip = FEATURE_TOOLTIPS[feature.key];
      const haystack = [
        feature.key,
        translateFeature(feature.name),
        tooltip ? translateTooltip(tooltip) : "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }),
  })).filter((category) => category.features.length > 0);
}

/** Add-on rows shown below the feature comparison; extra-user rates vary by plan. */
export function filterComparisonAddons({
  differencesOnly,
  searchQuery,
  labels,
}: {
  differencesOnly: boolean;
  searchQuery: string;
  labels: Record<"extraUsers" | "privateS3", string>;
}): Array<"extraUsers" | "privateS3"> {
  const normalized = searchQuery.trim().toLowerCase();
  const rows: Array<{
    key: "extraUsers" | "privateS3";
    differs: boolean;
  }> = [
    { key: "extraUsers", differs: true },
    { key: "privateS3", differs: false },
  ];
  return rows
    .filter((row) => !differencesOnly || row.differs)
    .filter(
      (row) =>
        !normalized || labels[row.key].toLowerCase().includes(normalized),
    )
    .map((row) => row.key);
}
