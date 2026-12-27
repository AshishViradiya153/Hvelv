/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postReduceSeats } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postReduceSeats, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
