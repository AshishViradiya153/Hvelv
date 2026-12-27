"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

import type { PlanKey } from "@hvelv/stripe/catalog";

import type { PlanHighlight } from "@/features/billing/shared/plans/planUi.ts";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import { BillingUpgradeDialog } from "./BillingUpgradeDialog";

export interface UpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  recPlanKey: PlanKey;
  resource?: PlanHighlight | undefined;
}

export type UpgradeDialogRender = (props: UpgradeDialogProps) => ReactNode;

const UpgradeDialogContext = createContext<UpgradeDialogRender | null>(null);

/** Gate decides, shell renders; community gates avoid importing Enterprise checkout. */
export function UpgradeDialogSlot(props: UpgradeDialogProps) {
  const render = useContext(UpgradeDialogContext);
  if (render) return <>{render(props)}</>;
  return (
    <BillingUpgradeDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={<Trans>Upgrade required</Trans>}
      description={
        <Trans>
          This needs a higher plan. Continue to billing to review plans.
        </Trans>
      }
      billingHref={orgSettingsUrl(props.organizationSlug, "billing")}
    />
  );
}

export function UpgradeDialogProvider({
  render,
  children,
}: {
  render: UpgradeDialogRender;
  children: ReactNode;
}) {
  return (
    <UpgradeDialogContext.Provider value={render}>
      {children}
    </UpgradeDialogContext.Provider>
  );
}
