export const DOCUMENT_DETAIL_TABS = [
  "overview",
  "analytics",
  "versions",
  "permissions",
  "activity",
] as const;

export type DocumentDetailTab = (typeof DOCUMENT_DETAIL_TABS)[number];
