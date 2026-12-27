/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postPreviewPlan } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postPreviewPlan, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
