export { capabilitiesFor } from "./capabilities.js";
export { createS3Client } from "./s3-client.js";
export {
  hostedAwsToResolved,
  isValidKeyPrefix,
  parseCustomerStorage,
  resolvedToFlatConfig,
} from "./parse-customer.js";
export type {
  StorageProvider,
  CustomerStorageV1,
  StorageTarget,
} from "./types.js";
export {
  STORAGE_PROVIDERS,
  isStorageProvider,
  needsEndpoint,
  defaultPathStyle,
  defaultRegion,
  assertProviderEndpoint,
  isLocalhostDevEndpoint,
  parseEndpoint,
  isBlockedHostname,
  isBlockedIpLiteral,
  isLoopbackAddress,
  normalizeHostname,
} from "./providers.js";
