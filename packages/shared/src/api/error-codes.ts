import { z } from "zod";

import { ERROR_CODES } from "./error-catalog.js";

export const ErrorCode = z.enum(ERROR_CODES);

export type ErrorCodes = z.infer<typeof ErrorCode>;

export {
  billingCodeStatus,
  ERROR_BASE_URI,
  ERROR_CATALOG,
  ERROR_CODES,
  errorCatalogEntry,
  errorCodeHttpStatus,
  errorCodeToHttpStatus,
  type ErrorCatalogEntry,
} from "./error-catalog.js";
