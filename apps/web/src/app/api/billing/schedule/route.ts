/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postReleaseSchedule } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postReleaseSchedule, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
