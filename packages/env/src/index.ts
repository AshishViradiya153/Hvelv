import { createEnv } from "@t3-oss/env-core";

import { serverEnv } from "./schemas.js";

/** Server-only: reads `process.env` at module scope, never import from client components. */
export const env = createEnv({
  server: serverEnv,
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  isServer: true,
  skipValidation: process.env["SKIP_ENV_VALIDATION"] === "true",
});
