/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { billingMutationAuthOptions } from "@/lib/api/handlers/billing/authOptions";
import { postCard } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postCard, {
  scope: "org",
  minRole: "admin",
  ...billingMutationAuthOptions,
});
