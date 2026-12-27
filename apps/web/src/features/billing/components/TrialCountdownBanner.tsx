/* @license Enterprise */

"use client";

import { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import { X } from "@hvelv/ui/components/icons";

import {
  isTrialEndingSoon,
  trialTimeLeft,
} from "@/features/billing/shared/subscriptions/trial/times.ts";
import { useOrgSubscription } from "@/features/organization";

const DISMISS_EVENT = "trial-banner-dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(DISMISS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(DISMISS_EVENT, onChange);
  };
}

/** Dismissible trial countdown banner at the bottom right. */
export function TrialCountdownBanner() {
  const { t } = useLingui();
  const params = useParams();
  const slug = typeof params["slug"] === "string" ? params["slug"] : undefined;
  const { subscription, hasPaymentMethod } = useOrgSubscription({
    organizationSlug: slug,
    accessOnly: true,
  });

  const trialEndsAt =
    subscription?.status === "trialing" && hasPaymentMethod === false
      ? subscription.trialEndsAt
      : null;
  const dismissKey = trialEndsAt ? `trial-banner:${trialEndsAt}` : null;
  const getSnapshot = useCallback(() => {
    if (!dismissKey) return false;
    try {
      return localStorage.getItem(dismissKey) === "1";
    } catch {
      return false;
    }
  }, [dismissKey]);
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, () => false);

  const left = trialEndsAt ? trialTimeLeft(new Date(trialEndsAt)) : null;
  if (!trialEndsAt || !isTrialEndingSoon(left) || dismissed || !slug) {
    return null;
  }

  const label =
    left.unit === "day"
      ? plural(left.value, {
          one: "# day left in trial",
          other: "# days left in trial",
        })
      : plural(left.value, {
          one: "# hour left in trial",
          other: "# hours left in trial",
        });
  const dismiss = () => {
    try {
      localStorage.setItem(`trial-banner:${trialEndsAt}`, "1");
    } catch {
      // Storage unavailable: dismissal applies for this render only.
    }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  };

  return (
    <div className="animate-in fade-in-0 slide-in-from-right-4 fixed right-4 bottom-4 z-50 max-w-[calc(100vw-2rem)] duration-300">
      <div className="border-primary/25 bg-primary/10 flex h-9 items-center gap-1 rounded-md border py-1 pr-1 pl-2.5 text-sm shadow-md">
        <Link
          href={`/organization/${slug}/settings/billing`}
          className="text-foreground decoration-primary/40 hover:text-primary hover:decoration-primary focus-visible:ring-primary my-[-1px] rounded-sm px-0 py-1 font-sans text-xs font-medium whitespace-nowrap underline underline-offset-4 outline-none focus-visible:ring-2"
        >
          {label}
        </Link>
        <span className="text-primary text-xs whitespace-nowrap">
          {t`Add a card to continue`}
        </span>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t`Dismiss trial reminder`}
          className="text-primary hover:bg-primary/15 m-0 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
