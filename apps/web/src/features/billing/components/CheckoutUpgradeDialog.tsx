/* @license Enterprise */
"use client";

import type { ReactNode } from "react";

import { PlanLimitDialog } from "./PlanLimitDialog";
import {
  UpgradeDialogProvider,
  type UpgradeDialogProps,
} from "./UpgradeDialogSlot";

function renderCheckoutDialog(props: UpgradeDialogProps): ReactNode {
  return <PlanLimitDialog {...props} />;
}

/** Enterprise shell: renders the Stripe checkout dialog in every upgrade slot. */
export function CheckoutUpgradeDialog({ children }: { children: ReactNode }) {
  return (
    <UpgradeDialogProvider render={renderCheckoutDialog}>
      {children}
    </UpgradeDialogProvider>
  );
}
