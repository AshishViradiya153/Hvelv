"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { UserAgent } from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import { PowerIcon, useAdvancedGate } from "@/features/billing";

import { DeviceOSLocationInfo, LockedDeviceRow } from "./DeviceOSLocationInfo";

export interface GatedDeviceOSLocationProps {
  organizationSlug: string;
  userAgent: UserAgent | null | undefined;
  userAgentError?: Error | null | undefined;
  loading?: boolean | undefined;
}

export function GatedDeviceOSLocation({
  organizationSlug,
  userAgent,
  userAgentError,
  loading = false,
}: GatedDeviceOSLocationProps) {
  const { locked, dataReady, guard, LimitDialog } = useAdvancedGate(
    organizationSlug,
    "viewerLocation",
  );
  const { t } = useLingui();

  if (!dataReady) {
    return <DeviceOSLocationInfo userAgent={undefined} loading />;
  }

  if (locked) {
    return (
      <>
        <div className="space-y-2">
          <h5 className="text-foreground text-sm font-medium">
            <Trans>Device, browser, OS & Location</Trans>
          </h5>
          <button
            type="button"
            className="group hover:bg-muted/50 focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors outline-none focus-visible:ring-2"
            onClick={() => guard(() => undefined)}
            aria-label={t`Upgrade to view location and device info`}
          >
            <PowerIcon className="text-primary size-3.5 shrink-0 opacity-70 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
            <LockedDeviceRow />
          </button>
        </div>
        {LimitDialog}
      </>
    );
  }

  return (
    <>
      <DeviceOSLocationInfo
        userAgent={userAgent}
        userAgentError={userAgentError}
        loading={loading}
      />
      {LimitDialog}
    </>
  );
}
