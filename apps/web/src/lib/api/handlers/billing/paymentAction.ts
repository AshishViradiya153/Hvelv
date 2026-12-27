/* @license Enterprise */

import { NextResponse } from "next/server";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getPaymentActionSecret } from "@/features/billing/server/subscriptions/stripe/billing/paymentActionSecret";
import type { OrganizationContext } from "@/lib/api/context";
import type { RouteParams } from "@/lib/api/routeParams";

/** Current org's pending-3DS secret, or null; admins only. */
export async function getPaymentAction(
  _request: Request,
  context: OrganizationContext,
  _params: RouteParams,
) {
  if (!isBillingEnabled()) {
    return NextResponse.json({ action: null }, { status: 200 });
  }

  const action = await getPaymentActionSecret(context.organizationId);
  return NextResponse.json({ action });
}
