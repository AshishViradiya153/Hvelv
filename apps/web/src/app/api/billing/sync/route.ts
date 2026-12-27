/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postSyncBilling } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postSyncBilling, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
