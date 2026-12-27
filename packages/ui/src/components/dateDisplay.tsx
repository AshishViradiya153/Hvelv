"use client";

import * as React from "react";

import { formatDate, formatRelativeTime } from "@hvelv/shared/lib/format";

import { useDateTimeContext } from "../context/datetimeContext";
import { TimestampInfo } from "./timestampInfo";

interface DateDisplayProps {
  readonly date: Date | string | number | null | undefined;
  readonly className?: string | undefined;
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined;
  readonly relative?: boolean | undefined;
}

export function DateDisplay({
  date,
  className,
  formatOptions,
  relative,
}: DateDisplayProps) {
  const { timeZone } = useDateTimeContext();
  const resolvedFormatOptions = React.useMemo(
    () =>
      formatOptions
        ? { ...formatOptions, ...(timeZone ? { timeZone } : {}) }
        : undefined,
    [formatOptions, timeZone],
  );

  const shouldUseRelative = relative ?? !resolvedFormatOptions;
  const dateObj = React.useMemo(() => {
    if (!date) return null;
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed;
  }, [date]);

  const [tick, setTick] = React.useState(0);

  const displayedText = React.useMemo(() => {
    if (!dateObj) return "";
    if (shouldUseRelative) {
      void tick;
      return formatRelativeTime(dateObj, { timeZone });
    }
    return formatDate(dateObj, resolvedFormatOptions ?? {});
  }, [dateObj, shouldUseRelative, resolvedFormatOptions, timeZone, tick]);

  React.useEffect(() => {
    if (!dateObj || !shouldUseRelative) return;

    const diffInSeconds = Math.floor((Date.now() - dateObj.getTime()) / 1000);

    let intervalMs: number;

    if (diffInSeconds < 60) {
      intervalMs = 10000;
    } else if (diffInSeconds < 3600) {
      intervalMs = 60000;
    } else if (diffInSeconds < 86400) {
      intervalMs = 3600000;
    } else {
      intervalMs = 86400000;
    }

    const interval = setInterval(() => {
      setTick((current) => current + 1);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [dateObj, shouldUseRelative]);

  if (!dateObj || !displayedText) return null;

  return (
    <TimestampInfo
      utcTimestamp={dateObj.toISOString()}
      label={displayedText}
      className={className}
    />
  );
}
