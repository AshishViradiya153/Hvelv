"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

interface BillingUpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  billingHref?: string | null | undefined;
}

export function BillingUpgradeDialog({
  open,
  onOpenChange,
  title,
  description,
  billingHref,
}: BillingUpgradeDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            text={t`Cancel`}
          />
          {billingHref ? (
            <Button asChild>
              <Link href={billingHref}>{t`Go to Billing`}</Link>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
