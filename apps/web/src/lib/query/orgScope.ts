/** Org scope every org-scoped query needs: the slug to key the cache by, plus the id when already known. */
export type OrgScope = {
  organizationSlug: string;
  organizationId?: string | undefined;
};
