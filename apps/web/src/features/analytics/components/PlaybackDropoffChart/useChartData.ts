"use client";

import { useMemo } from "react";

import {
  isValidBucketSize,
  resolveBucketSize,
  type PlaybackDropoffRow,
} from "@/features/analytics/shared/playback/playbackDropoff.ts";
import type { DocVersion } from "@/features/content/server";

export { resolveBucketSize };

interface ChartOptions {
  versions: DocVersion[];
  effectiveVersionNumbers: number[] | null;
  dropoff: PlaybackDropoffRow[];
  dropoffIsPending: boolean;
  dropoffError: Error | null | undefined;
  validDocumentLength: number | null;
  bucketSize?: number | undefined;
}

export function useChartData({
  versions,
  effectiveVersionNumbers,
  dropoff,
  dropoffIsPending,
  dropoffError,
  validDocumentLength,
  bucketSize = 5,
}: ChartOptions) {
  const maxDocumentLength = useMemo(() => {
    if (!effectiveVersionNumbers || effectiveVersionNumbers.length === 0) {
      return validDocumentLength;
    }

    const versionLengths = effectiveVersionNumbers
      .map((vn) => {
        const version = versions.find((v) => v.versionNumber === vn);
        return version?.length;
      })
      .filter((length): length is number => length != null && length > 0);

    if (versionLengths.length === 0) {
      return validDocumentLength;
    }
    const maxLength = Math.max(...versionLengths);
    return maxLength;
  }, [effectiveVersionNumbers, versions, validDocumentLength]);

  const measuredVersions = useMemo(() => {
    if (dropoff.length === 0) {
      return new Set<number>();
    }
    const versionsSet = new Set<number>();
    dropoff.forEach((d) => {
      versionsSet.add(d.versionNumber);
    });
    return versionsSet;
  }, [dropoff]);

  const chartRows = useMemo(() => {
    const declaredBucket = dropoff.find(
      (d) => d.bucketSize != null,
    )?.bucketSize;
    const effectiveBucket = isValidBucketSize(declaredBucket)
      ? declaredBucket
      : bucketSize;

    const maxTime = maxDocumentLength
      ? maxDocumentLength
      : dropoff.length > 0
        ? Math.max(...dropoff.map((d) => d.startTime)) + effectiveBucket
        : 3600;

    const placeholderRows = (showMessage: boolean, isEmpty: boolean) => {
      const placeholderMaxTime = maxDocumentLength ?? 100;
      const sampleInterval = placeholderMaxTime > 600 ? 5 : 1;
      const dataLength = Math.ceil(placeholderMaxTime / sampleInterval) + 1;
      const baseViews = 100;

      const data: Array<Record<string, number | string>> = [];
      for (let i = 0; i < dataLength; i++) {
        const time = i * sampleInterval;
        if (time > placeholderMaxTime) break;

        const progress = time / (placeholderMaxTime || 1);
        const dropoffPattern = (1 - progress * 0.7) ** 1.5;
        const uniqueViews = Math.round(baseViews * dropoffPattern);
        const totalViews = Math.round(uniqueViews * 1.2);

        data.push({
          time,
          uniqueViews,
          totalViews,
        });
      }

      const lastPoint = data.at(-1);
      if (lastPoint && (lastPoint["time"] as number) < placeholderMaxTime) {
        data.push({
          time: placeholderMaxTime,
          uniqueViews: 0,
          totalViews: 0,
        });
      }

      return {
        data,
        isPlaceholder: true,
        showSelectMessage: showMessage,
        isEmpty,
        dataKeys: [],
        measuredVersions: [],
        yMax: Math.round(baseViews * 1.2),
        bucketSize: sampleInterval,
      };
    };

    if (!effectiveVersionNumbers || effectiveVersionNumbers.length === 0) {
      return placeholderRows(true, false);
    }

    if (dropoffIsPending || dropoffError || dropoff.length === 0) {
      return placeholderRows(false, dropoff.length === 0);
    }

    const sampleInterval = effectiveBucket;
    const dataLength = Math.ceil(maxTime / sampleInterval) + 1;

    const bucketMap = new Map<
      number,
      Map<number, { uniqueViews: number; totalViews: number }>
    >();
    const effectiveVersionSet = new Set(effectiveVersionNumbers);

    dropoff.forEach((d) => {
      if (d.startTime <= maxTime && effectiveVersionSet.has(d.versionNumber)) {
        let versionMap = bucketMap.get(d.startTime);
        if (!versionMap) {
          versionMap = new Map();
          bucketMap.set(d.startTime, versionMap);
        }

        const existing = versionMap.get(d.versionNumber);
        if (existing) {
          existing.uniqueViews = Math.max(existing.uniqueViews, d.uniqueViews);
          existing.totalViews = Math.max(existing.totalViews, d.totalViews);
        } else {
          versionMap.set(d.versionNumber, {
            uniqueViews: d.uniqueViews,
            totalViews: d.totalViews,
          });
        }
      }
    });

    const dataMap = new Map<
      number,
      Map<number, { uniqueViews: number; totalViews: number }>
    >();
    // Server buckets start at multiples of the same interval the output
    // samples, so map each bucket once instead of expanding every second.
    bucketMap.forEach((versionMap, bucketStart) => {
      dataMap.set(bucketStart, versionMap);
    });

    const data: Array<Record<string, number | string>> = [];
    for (let i = 0; i < dataLength; i++) {
      const time = i * sampleInterval;
      if (time > maxTime) break;

      const times: Record<string, number | string> = {
        time,
      };

      effectiveVersionNumbers.forEach((vn) => {
        times[`v${vn}_unique_views`] = 0;
        times[`v${vn}_total_views`] = 0;
      });

      const versionMap = dataMap.get(time);
      if (versionMap) {
        versionMap.forEach((values, vn) => {
          times[`v${vn}_unique_views`] = values.uniqueViews;
          times[`v${vn}_total_views`] = Math.max(
            0,
            values.totalViews - values.uniqueViews,
          );
        });
      }

      data.push(times);
    }

    if (data.length > 0) {
      const lastPoint = data.at(-1);
      const lastTime = lastPoint ? (lastPoint["time"] as number) : maxTime;
      if (lastTime < maxTime) {
        const finalTimes: Record<string, number | string> = {
          time: maxTime,
        };
        effectiveVersionNumbers.forEach((vn) => {
          finalTimes[`v${vn}_unique_views`] = 0;
          finalTimes[`v${vn}_total_views`] = 0;
        });
        const versionMap = dataMap.get(maxTime);
        if (versionMap) {
          versionMap.forEach((values, vn) => {
            finalTimes[`v${vn}_unique_views`] = values.uniqueViews;
            finalTimes[`v${vn}_total_views`] = Math.max(
              0,
              values.totalViews - values.uniqueViews,
            );
          });
        }
        data.push(finalTimes);
      }
    }

    const dataKeys: string[] = [];
    effectiveVersionNumbers.forEach((vn) => {
      dataKeys.push(`v${vn}_unique_views`);
      dataKeys.push(`v${vn}_total_views`);
    });

    let yMax = 0;
    for (const point of data) {
      for (const vn of effectiveVersionNumbers) {
        const stackHeight =
          (point[`v${vn}_unique_views`] as number) +
          (point[`v${vn}_total_views`] as number);
        if (stackHeight > yMax) yMax = stackHeight;
      }
    }

    return {
      data,
      isPlaceholder: false,
      showSelectMessage: false,
      isEmpty: false,
      dataKeys,
      measuredVersions: Array.from(measuredVersions),
      yMax,
      bucketSize: effectiveBucket,
    };
  }, [
    dropoff,
    dropoffIsPending,
    dropoffError,
    maxDocumentLength,
    effectiveVersionNumbers,
    measuredVersions,
    bucketSize,
  ]);

  return { chartRows, measuredVersions };
}

export type ChartPayload = ReturnType<typeof useChartData>["chartRows"];
