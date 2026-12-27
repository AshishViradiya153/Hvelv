import { formatDisplayDate } from "@hvelv/shared/lib/format";
import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { intlLocale } from "@hvelv/shared/lib/i18n/intlLocale";
import { dateTimeFormat } from "@hvelv/shared/lib/intlDateTimeFormat";

export function formatDateTime(
  date: Date,
  locale: AppLocale,
  timeZone = "UTC",
  hour12 = true,
): string {
  return dateTimeFormat(intlLocale(locale), {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12,
    timeZone,
    timeZoneName: "short",
  }).format(date);
}

export function formatShortDate(
  date: Date,
  locale: AppLocale,
  timeZone = "UTC",
): string {
  return formatDisplayDate(date, {
    locale: intlLocale(locale),
    timeZone,
    timeZoneLabel: "suffix",
  });
}
