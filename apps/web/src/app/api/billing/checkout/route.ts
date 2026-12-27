/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postCheckout } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postCheckout, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
