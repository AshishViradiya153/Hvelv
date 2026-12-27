"use client";

import { useLingui } from "@lingui/react/macro";
import { fromZonedTime } from "date-fns-tz";

import { dateTimeFormat } from "@hvelv/shared/lib/intlDateTimeFormat";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";
import { TableCell, TableRow } from "@hvelv/ui/components/table";

import { addCalendarDays } from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";

interface DateHeaderRowProps {
  dateKey: string;
  isCollapsed: boolean;
  columnCount: number;
  timeZone: string;
  onToggle: (dateKey: string) => void;
}

export function DateHeaderRow({
  dateKey,
  isCollapsed,
  columnCount,
  timeZone,
  onToggle,
}: DateHeaderRowProps) {
  const { t, i18n } = useLingui();

  const todayKey = zonedDateKey(new Date(), timeZone);
  const yesterdayKey = addCalendarDays(todayKey, -1);

  let dateLabel: string;
  if (dateKey === todayKey) {
    dateLabel = t`Today`;
  } else if (dateKey === yesterdayKey) {
    dateLabel = t`Yesterday`;
  } else {
    const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!dateParts) {
      dateLabel = dateKey;
    } else {
      const year = Number(dateParts[1]);
      const month = Number(dateParts[2]);
      const day = Number(dateParts[3]);
      dateLabel = dateTimeFormat(i18n.locale, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone,
      }).format(
        fromZonedTime(new Date(year, month - 1, day, 12, 0, 0), timeZone),
      );
    }
  }

  const ChevronIcon = isCollapsed ? ChevronRight : ChevronDown;

  return (
    <TableRow className="bg-muted/30 hover:bg-muted/50 transition-colors">
      <TableCell
        colSpan={columnCount}
        className="text-foreground py-3 font-medium"
      >
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-2 text-left"
          aria-expanded={!isCollapsed}
          onClick={() => onToggle(dateKey)}
        >
          <ChevronIcon className="text-muted-foreground h-4 w-4 shrink-0 transition-transform" />
          <span>{dateLabel}</span>
        </button>
      </TableCell>
    </TableRow>
  );
}
