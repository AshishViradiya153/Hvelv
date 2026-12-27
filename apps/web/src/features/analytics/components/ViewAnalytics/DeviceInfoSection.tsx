"use client";

import { DeviceOSLocationInfo } from "@/features/analytics/components/panels/device/DeviceOSLocationInfo";
import { GatedDeviceOSLocation } from "@/features/analytics/components/panels/device/GatedDeviceOSLocation";
import type { UserAgent } from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import { toErrorOrNull } from "@/features/analytics/shared/utils/analytics.ts";

export interface DeviceInfoSectionProps {
  organizationSlug?: string | null | undefined;
  userAgent: UserAgent | undefined | null;
  userAgentError: unknown;
  loading?: boolean | undefined;
}

export function DeviceInfoSection({
  organizationSlug,
  userAgent,
  userAgentError,
  loading,
}: DeviceInfoSectionProps) {
  if (organizationSlug) {
    return (
      <GatedDeviceOSLocation
        organizationSlug={organizationSlug}
        userAgent={userAgent}
        userAgentError={toErrorOrNull(userAgentError)}
        loading={loading}
      />
    );
  }
  return (
    <DeviceOSLocationInfo
      userAgent={userAgent}
      userAgentError={toErrorOrNull(userAgentError)}
      loading={loading}
    />
  );
}
