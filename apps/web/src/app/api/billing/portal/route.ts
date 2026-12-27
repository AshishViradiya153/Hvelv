/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postPortal } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postPortal, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
