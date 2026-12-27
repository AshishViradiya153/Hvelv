"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { ArrowUpRight } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { PowerIcon } from "@/features/billing/hooks/powerIcon";
import {
  isTrialEnded,
  isTrialing,
  trialNeedsCard,
} from "@/features/billing/shared/subscriptions/subscriptionView";
import useOrgSubscription from "@/features/organization/hooks/billing/useOrgSubscription";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

interface TrialUpgradeFooterProps {
  organizationSlug?: string | undefined;
  isCollapsed?: boolean | undefined;
}

export function TrialUpgradeFooter({
  organizationSlug,
  isCollapsed = false,
}: TrialUpgradeFooterProps) {
  const { t } = useLingui();
  const { subscription, isPending, hasPaymentMethod } = useOrgSubscription({
    organizationSlug,
    enabled: Boolean(organizationSlug),
  });

  if (isPending || !organizationSlug || !subscription) {
    return null;
  }

  const trialing = isTrialing(subscription);
  const expired = isTrialEnded(subscription);
  if (!trialing && !expired) return null;
  if (trialing && !trialNeedsCard(subscription, hasPaymentMethod)) return null;

  const title = t`Subscribe Now`;
  const href = orgSettingsUrl(organizationSlug, "billing");
  const toneCls = expired
    ? "border-destructive/25 bg-destructive/8 hover:bg-destructive/12"
    : "border-primary/20 bg-primary/8 hover:bg-primary/12";
  const iconTone = expired ? "text-destructive" : "text-primary";

  if (isCollapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={href}
            aria-label={title}
            className={cn(
              "mx-auto flex size-8 items-center justify-center rounded-md border transition-colors",
              toneCls,
            )}
          >
            <PowerIcon className={cn("size-3.5", iconTone)} />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right" align="center">
          {title}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Link
      href={href}
      className={cn(
        "group/trial-upgrade flex w-full items-center gap-2 rounded-md border px-2 py-1.5 transition-colors",
        toneCls,
      )}
    >
      <PowerIcon className={cn("size-3.5 shrink-0", iconTone)} />
      <span className="text-foreground min-w-0 flex-1 truncate text-xs font-medium">
        {title}
      </span>
      <ArrowUpRight
        className="text-muted-foreground size-3.5 shrink-0 opacity-70 transition-all group-hover/trial-upgrade:translate-x-0.5 group-hover/trial-upgrade:-translate-y-0.5 group-hover/trial-upgrade:opacity-100"
        aria-hidden
      />
    </Link>
  );
}
