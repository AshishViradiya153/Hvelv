import type { AccountNavTab } from "@/lib/utils/routes/accountNav";

export type OrgNavOrg = { slug: string } | null;

export type AccountTabWithLabel = AccountNavTab & { label: string };

export type ExpandedSections = {
  datarooms: boolean;
  account: boolean;
};
