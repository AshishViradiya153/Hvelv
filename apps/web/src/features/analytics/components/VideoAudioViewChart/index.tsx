"use client";

import { useCallback, useMemo } from "react";

import { formatDisplayDate } from "@hvelv/shared/lib/format";
import { Card, CardContent } from "@hvelv/ui/components/card";

import { DeviceOSLocationInfo } from "@/features/analytics/components/panels/device/DeviceOSLocationInfo";
import { GatedDeviceOSLocation } from "@/features/analytics/components/panels/device/GatedDeviceOSLocation";
import {
  deriveDocumentLength,
  useChartData,
} from "@/features/analytics/components/VideoAudioViewChart/data/useChartData";
import { usePlaceholderChartData } from "@/features/analytics/components/VideoAudioViewChart/data/usePlaceholderChartData";
import { PlaybackTimeline } from "@/features/analytics/components/VideoAudioViewChart/timeline/PlaybackTimeline";
import type { UserAgent } from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import type { PlaybackSegment } from "@/features/analytics/hooks/query/visits/usePlaybackSegments";
import { toErrorOrNull } from "@/features/analytics/shared/utils/analytics.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";
import { formatTime as formatTimeUtil } from "@/lib/utils";

import { ChartStatsHeader } from "./ChartStatsHeader";
import type { ChartRowDisplay, ChartStatus } from "./types";

interface VideoAudioViewChartProps {
  playbackSegments: PlaybackSegment[];
  loading: boolean;
  error: unknown;
  documentLength: number | null;
  versionNumber: number | null;
  userAgent?: UserAgent | null | undefined;
  userAgentLoading?: boolean | undefined;
  userAgentError?: unknown;
  organizationSlug?: string | null | undefined;
}

export function VideoAudioViewChart({
  playbackSegments,
  loading,
  error,
  documentLength,
  versionNumber,
  userAgent,
  userAgentLoading,
  userAgentError,
  organizationSlug,
}: VideoAudioViewChartProps) {
  const resolvedTimeZone = useResolvedTimezone();
  const { hour12 } = useUserFormatPrefs();

  const formatTime = useCallback((seconds: number) => {
    return formatTimeUtil(seconds);
  }, []);

  const formatTimestamp = useCallback(
    (timestamp: number) => {
      return formatDisplayDate(timestamp, {
        time: true,
        seconds: true,
        hour2Digit: true,
        timeZone: resolvedTimeZone,
        hour12,
      });
    },
    [resolvedTimeZone, hour12],
  );

  const derivedDocumentLength = deriveDocumentLength(
    documentLength,
    playbackSegments,
  );

  // One normalization for every geometry consumer below: a 0/NaN length is
  // "unknown", not a divisor (it would turn every bar width into NaN%).
  const effectiveDocumentLength =
    documentLength != null && documentLength > 0
      ? documentLength
      : derivedDocumentLength != null && derivedDocumentLength > 0
        ? derivedDocumentLength
        : 100;

  const placeholderChart = usePlaceholderChartData(effectiveDocumentLength);

  const chartSeries = useChartData({
    playbackSegments,
    loading,
    error,
    documentLength,
    derivedDocumentLength,
    formatTimestamp,
    placeholderChart,
  });

  const watchedDuration = useMemo(() => {
    return playbackSegments.reduce((total, segment) => {
      return total + (segment.endTime - segment.startTime);
    }, 0);
  }, [playbackSegments]);

  const chartDataArray: ChartRowDisplay[] = chartSeries.data;
  const isPlaceholder = chartSeries.isPlaceholder;
  const chartState: ChartStatus = chartSeries.state;

  const chartRows = chartSeries.data;
  const chartSegments = useMemo(() => {
    if (isPlaceholder) return [];
    return chartRows.map((row) => ({
      label:
        row.startTime === row.endTime
          ? formatTime(row.startTime)
          : `${formatTime(row.startTime)}–${formatTime(row.endTime)}`,
      duration:
        Number.isFinite(row.duration) && row.duration > 0 ? row.duration : 0,
      timestamp: row.timestampFormatted,
    }));
  }, [isPlaceholder, chartRows, formatTime]);

  const rowHeight = 40;
  const chartHeight = chartDataArray.length * rowHeight + 60;

  return (
    <div className="space-y-3">
      <Card>
        <ChartStatsHeader
          versionNumber={versionNumber}
          loading={loading}
          isPlaceholder={isPlaceholder}
          chartState={chartState}
          effectiveDocumentLength={effectiveDocumentLength}
          watchedDuration={watchedDuration}
          formatTime={formatTime}
          segments={chartSegments}
        />
        <CardContent>
          <PlaybackTimeline
            data={chartDataArray}
            chartHeight={chartHeight}
            effectiveDocumentLength={effectiveDocumentLength}
            formatTime={formatTime}
          />
        </CardContent>
      </Card>
      {organizationSlug ? (
        <GatedDeviceOSLocation
          organizationSlug={organizationSlug}
          userAgent={userAgent}
          userAgentError={toErrorOrNull(userAgentError)}
          loading={userAgentLoading}
        />
      ) : (
        <DeviceOSLocationInfo
          userAgent={userAgent}
          userAgentError={toErrorOrNull(userAgentError)}
          loading={userAgentLoading}
        />
      )}
    </div>
  );
}
