/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postPrivateS3Cancel } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postPrivateS3Cancel, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
