"use client";

import { useLingui } from "@lingui/react/macro";

import { Globe } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import {
  getBrowserIcon,
  getDeviceIcon,
  getOSIcon,
} from "@/features/analytics/components/DeviceBreakdown";
import type { UserAgent } from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import { CountryFlagImage } from "@/lib/i18n/localeFlag";

interface DeviceOSLocationInfoProps {
  userAgent: UserAgent | null | undefined;
  userAgentError?: Error | null | undefined;
  loading?: boolean | undefined;
}

const inlineIconClass = "size-3.5 shrink-0 text-muted-foreground";

function DotSeparator() {
  return (
    <span className="text-muted-foreground/40 px-1 select-none" aria-hidden>
      ·
    </span>
  );
}

const lockedRowSegmentClass =
  "text-foreground inline-flex max-w-[min(100%,14rem)] items-center gap-1.5 truncate";

export function LockedDeviceRow() {
  const { t } = useLingui();
  const device = t`Desktop`;
  const browser = t`Chrome`;
  const os = "macOS";
  const country = "US";
  const location = t`San Francisco, US`;

  return (
    <span
      className="pointer-events-none flex min-w-0 flex-1 flex-wrap items-center text-sm leading-snug select-none"
      aria-hidden
    >
      <span className={lockedRowSegmentClass}>
        {getDeviceIcon(device, inlineIconClass)}
        <span className="truncate">{device}</span>
      </span>

      <DotSeparator />

      <span className={lockedRowSegmentClass}>
        {getBrowserIcon(browser, inlineIconClass)}
        <span className="truncate">{browser}</span>
      </span>

      <DotSeparator />

      <span className={lockedRowSegmentClass}>
        {getOSIcon(os, inlineIconClass)}
        <span className="truncate">{os}</span>
      </span>

      <DotSeparator />

      <span className={`${lockedRowSegmentClass} max-w-[min(100%,18rem)]`}>
        <CountryFlagImage
          countryCode={country}
          heightClassName="h-3.5"
          className="rounded-[2px]"
        />
        <span className="truncate">{location}</span>
      </span>
    </span>
  );
}

export function DeviceOSLocationInfo({
  userAgent,
  userAgentError,
  loading = false,
}: DeviceOSLocationInfoProps) {
  const { t } = useLingui();
  const locationText =
    userAgent?.city && userAgent.country
      ? `${userAgent.city}, ${userAgent.country}`
      : userAgent?.country || t`Unknown`;

  const rowSegmentClass =
    "text-foreground inline-flex max-w-[min(100%,14rem)] items-center gap-1.5 truncate";

  return (
    <div className="space-y-2" aria-busy={loading || undefined}>
      <h5 className="text-foreground text-sm font-medium">
        {t`Device, browser, OS & Location`}
      </h5>
      {loading ? (
        <Skeleton className="h-4 w-full max-w-xl" />
      ) : userAgentError || !userAgent ? (
        <p className="text-muted-foreground text-sm">{t`Not available`}</p>
      ) : (
        <div className="text-foreground flex flex-wrap items-center text-sm leading-snug">
          <span className={rowSegmentClass}>
            {getDeviceIcon(userAgent.device, inlineIconClass)}
            <span className="truncate">{userAgent.device}</span>
          </span>

          <DotSeparator />

          <span className={rowSegmentClass}>
            {getBrowserIcon(userAgent.browser, inlineIconClass)}
            <span className="truncate">{userAgent.browser}</span>
          </span>

          <DotSeparator />

          <span className={rowSegmentClass}>
            {getOSIcon(userAgent.os, inlineIconClass)}
            <span className="truncate">{userAgent.os}</span>
          </span>

          <DotSeparator />

          <span className={`${rowSegmentClass} max-w-[min(100%,18rem)]`}>
            {userAgent.country ? (
              <CountryFlagImage
                countryCode={userAgent.country}
                heightClassName="h-3.5"
                className="rounded-[2px]"
              />
            ) : (
              <Globe className={inlineIconClass} />
            )}
            <span className="truncate">{locationText}</span>
          </span>
        </div>
      )}
    </div>
  );
}
