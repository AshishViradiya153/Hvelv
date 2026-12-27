import { fromZonedTime, toZonedTime } from "date-fns-tz";

import { addCalendarDays, dayStartUtc } from "@/lib/localization/calendarDay";
import { detectTz } from "@/lib/localization/tz";

function zonedToLocal(utc: Date, timeZone: string): Date {
  const systemTimeZone = detectTz();
  const zoned = toZonedTime(utc, timeZone);
  return fromZonedTime(
    new Date(
      zoned.getFullYear(),
      zoned.getMonth(),
      zoned.getDate(),
      zoned.getHours(),
      zoned.getMinutes(),
      zoned.getSeconds(),
      zoned.getMilliseconds(),
    ),
    systemTimeZone,
  );
}

export function utcToPickerAt(utc: Date, timeZone: string): Date {
  return zonedToLocal(utc, timeZone);
}

export function utcFromPickerAt(at: Date, timeZone: string): Date {
  return fromZonedTime(
    new Date(
      at.getFullYear(),
      at.getMonth(),
      at.getDate(),
      at.getHours(),
      at.getMinutes(),
      at.getSeconds(),
      at.getMilliseconds(),
    ),
    timeZone,
  );
}

/** `YYYY-MM-DD` key of a picker day's local wall fields. */
export function pickerDayKey(pickerDay: Date): string {
  const year = String(pickerDay.getFullYear()).padStart(4, "0");
  const month = String(pickerDay.getMonth() + 1).padStart(2, "0");
  const day = String(pickerDay.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function pickerDayUtc(pickerDay: Date, timeZone: string): Date {
  return dayStartUtc(pickerDayKey(pickerDay), timeZone);
}

export function zonedToPicker(
  fromUtc: Date,
  toExclusiveUtc: Date,
  timeZone: string,
): { from: Date; to: Date } {
  return {
    from: zonedToLocal(fromUtc, timeZone),
    to: zonedToLocal(new Date(toExclusiveUtc.getTime() - 1), timeZone),
  };
}

export function pickerUtcBounds(
  from: Date,
  to: Date,
  timeZone: string,
): { fromUtc: Date; toExclusiveUtc: Date } {
  const fromKey = pickerDayKey(from);
  const toKey = pickerDayKey(to);
  return {
    fromUtc: dayStartUtc(fromKey, timeZone),
    toExclusiveUtc: dayStartUtc(addCalendarDays(toKey, 1), timeZone),
  };
}
