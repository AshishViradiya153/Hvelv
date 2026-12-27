"use client";

import type { ComponentProps } from "react";
import { formatInTimeZone } from "date-fns-tz";

import { DateDisplay } from "@hvelv/ui/components/dateDisplay";
import { TimestampInfo } from "@hvelv/ui/components/timestampInfo";

import { TimeZoneAbbreviation } from "@/components/common/TimeZoneAbbreviation";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";

type DateDisplayProps = ComponentProps<typeof DateDisplay>;

type FormattedDateTimeProps = DateDisplayProps & {
  showTimeZoneAbbreviation?: boolean | undefined;
  abbreviationTimeZone?: string | undefined;
};

const MONTH_TOKENS: Record<string, string> = {
  short: "MMM",
  long: "MMMM",
  numeric: "M",
  "2-digit": "MM",
};

const DAY_TOKENS: Record<string, string> = {
  numeric: "d",
  "2-digit": "dd",
};

// Preference-ordered pattern; null = delegate to Intl (DateDisplay).
function patternFor(
  formatOptions: Intl.DateTimeFormatOptions,
  dateFormat: string,
  prefHour12: boolean,
): string | null {
  if (!formatOptions.month || !formatOptions.day) return null;
  if (
    formatOptions.weekday ||
    formatOptions.era ||
    formatOptions.timeZoneName
  ) {
    return null;
  }
  const monthToken = MONTH_TOKENS[formatOptions.month];
  const dayToken = DAY_TOKENS[formatOptions.day];
  if (!monthToken || !dayToken) return null;
  const yearToken = "yyyy";
  const parts =
    dateFormat === "day-first"
      ? [dayToken, monthToken, yearToken]
      : dateFormat === "year-first"
        ? [yearToken, monthToken, dayToken]
        : [monthToken, dayToken, yearToken];
  let pattern = parts.filter(Boolean).join(" ");
  if (formatOptions.hour || formatOptions.minute) {
    const hour12 = formatOptions.hour12 ?? prefHour12;
    pattern += ` ${hour12 ? "h" : "HH"}:mm${formatOptions.second ? ":ss" : ""}${hour12 ? " aa" : ""}`;
  }
  return pattern;
}

export function FormattedDateTime({
  showTimeZoneAbbreviation = true,
  abbreviationTimeZone,
  className,
  ...dateDisplayProps
}: FormattedDateTimeProps) {
  const resolvedTimeZone = useResolvedTimezone();
  const { dateFormat, hour12: prefHour12 } = useUserFormatPrefs();

  const date = dateDisplayProps.date;
  const instant =
    date == null ? null : date instanceof Date ? date : new Date(date);

  if (!instant || Number.isNaN(instant.getTime())) {
    return <DateDisplay {...dateDisplayProps} className={className} />;
  }

  const { formatOptions, relative } = dateDisplayProps;
  const pattern =
    !relative && formatOptions
      ? patternFor(formatOptions, dateFormat, prefHour12)
      : null;
  const displayNode = pattern ? (
    <TimestampInfo
      utcTimestamp={instant.toISOString()}
      label={formatInTimeZone(instant, resolvedTimeZone, pattern)}
      className={className}
    />
  ) : (
    <DateDisplay {...dateDisplayProps} className={className} />
  );

  if (!showTimeZoneAbbreviation) {
    return displayNode;
  }

  return (
    <span className="inline-flex items-center gap-1">
      {displayNode}
      <TimeZoneAbbreviation instant={instant} timeZone={abbreviationTimeZone} />
    </span>
  );
}
