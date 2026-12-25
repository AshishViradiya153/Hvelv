// Client-safe surface: no AWS SDK. Isomorphic code imports this subpath; server code imports the root.

export { parseCustomerStorage } from "./parse-customer.js";
export type { StorageProvider, CustomerStorageV1 } from "./types.js";
export {
  STORAGE_PROVIDERS,
  isStorageProvider,
  needsEndpoint,
  defaultPathStyle,
  defaultRegion,
  assertProviderEndpoint,
} from "./providers.js";
