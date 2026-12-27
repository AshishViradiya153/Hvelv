"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { formatDisplayDate } from "@hvelv/shared/lib/format";
import { useDateTimeContext } from "@hvelv/ui/context/datetimeContext";

interface CardMetaDateProps {
  date: Date | string | number | null | undefined;
  formatOptions?: Intl.DateTimeFormatOptions | undefined;
  timeZone?: string | undefined;
  className?: string | undefined;
}

export function CardMetaDate({
  date,
  formatOptions,
  timeZone: timeZoneProp,
  className,
}: CardMetaDateProps) {
  const { i18n } = useLingui();
  const { timeZone: contextTimeZone } = useDateTimeContext();

  const { iso, label } = useMemo(() => {
    if (date == null) return { iso: null, label: "" };
    const parsed = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(parsed.getTime())) return { iso: null, label: "" };

    const timeZone = timeZoneProp ?? contextTimeZone;
    const label = formatDisplayDate(parsed, {
      locale: i18n.locale,
      timeZone,
      month: formatOptions?.month,
      day: formatOptions?.day,
      year: formatOptions?.year,
    });
    return { iso: parsed.toISOString(), label };
  }, [date, formatOptions, timeZoneProp, contextTimeZone, i18n.locale]);

  if (!iso || !label) return null;

  return (
    <time dateTime={iso} className={className}>
      {label}
    </time>
  );
}
