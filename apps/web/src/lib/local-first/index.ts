/** Lean catalogs for pickers; fat docs stay network-backed, server owns writes. */

export { CatalogIdbCache } from "./CatalogIdbCache";
export { OrgCatalogStore } from "./OrgCatalogStore";
export {
  catalogFail,
  guardCatalogSync,
  registerCatalogStore,
  type CatalogMutation,
} from "./catalogRegistry";
export { useOrgCatalog } from "./useOrgCatalog";
export { PendingCreateRegistry } from "./pendingCreate";

/** Optimistic catalog writes never need a server revalidation afterwards. */
export function catalogWriteOptions(organizationId: string) {
  return { revalidate: false as const, organizationId };
}
