/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postContinuePlan } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postContinuePlan, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
