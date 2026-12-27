/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { getPaymentAction } from "@/lib/api/handlers/billing/paymentAction";

export const GET = withAuth(getPaymentAction, {
  scope: "org",
  minRole: "admin",
});
