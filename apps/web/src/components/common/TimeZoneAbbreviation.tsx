"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { useUserTimezone } from "@/hooks/preferences/useUserTimezone";
import { tzAbbrev } from "@/lib/localization/tz";

type TimeZoneAbbreviationProps = {
  instant: Date;
  timeZone?: string | undefined;
  className?: string | undefined;
};

export function TimeZoneAbbreviation({
  instant,
  timeZone: timeZoneParam,
  className,
}: TimeZoneAbbreviationProps) {
  const { userTimezone, isSystemTz, systemTimeZone } = useUserTimezone();

  const zone = timeZoneParam ?? userTimezone;
  const shouldUseParamsTimeZone =
    timeZoneParam != null &&
    timeZoneParam.length > 0 &&
    systemTimeZone !== timeZoneParam;
  const shouldShow = !isSystemTz || shouldUseParamsTimeZone;

  if (!shouldShow) {
    return null;
  }

  const suffix = tzAbbrev(instant, zone);

  return (
    <span
      className={cn(
        "text-muted-foreground shrink-0 text-xs select-none",
        className,
      )}
    >
      {suffix}
    </span>
  );
}
