/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postAddSeat } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postAddSeat, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
