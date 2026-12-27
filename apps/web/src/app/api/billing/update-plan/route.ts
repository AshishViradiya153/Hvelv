/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postUpdatePlan } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postUpdatePlan, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
