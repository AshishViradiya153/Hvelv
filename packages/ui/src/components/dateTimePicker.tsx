"use client";

import * as React from "react";
import {
  addYears,
  format,
  isAfter,
  isBefore,
  startOfDay,
  startOfMonth,
} from "date-fns";

import { CalendarIcon } from "@hvelv/ui/components/icons";

import { stripUndefined } from "../lib/stripUndefined";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { ScrollArea, ScrollBar } from "./scrollArea";

const DEFAULT_FUTURE_YEARS = 10;

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

const HOURS_24 = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
  22, 23,
] as const;

const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5);

const AM_PM = ["AM", "PM"] as const;

type AmPm = (typeof AM_PM)[number];

type TimeChangeType = "hour" | "minute" | "ampm";

function monthAt(date: Date): Date {
  return startOfMonth(date);
}

function futureEndMonth(from: Date, years = DEFAULT_FUTURE_YEARS): Date {
  return startOfMonth(addYears(from, years));
}

function cloneDate(date: Date): Date {
  return new Date(date.getTime());
}

function applyDefaultTime(
  target: Date,
  source: Date | undefined,
  dateOnly: boolean,
): void {
  if (dateOnly) {
    target.setHours(0, 0, 0, 0);
    return;
  }

  if (source) {
    target.setHours(source.getHours(), source.getMinutes(), 0, 0);
    return;
  }

  target.setHours(12, 0, 0, 0);
}

function setHour12(date: Date, hour12: number, isPm: boolean): Date {
  const next = cloneDate(date);

  const normalized = hour12 % 12;

  const hour24 = isPm
    ? normalized === 0
      ? 12
      : normalized + 12
    : normalized === 0
      ? 0
      : normalized;

  next.setHours(hour24, next.getMinutes(), 0, 0);

  return next;
}

function setAmPm(date: Date, ampm: AmPm): Date {
  const next = cloneDate(date);

  const hour12 = next.getHours() % 12 || 12;

  return setHour12(next, hour12, ampm === "PM");
}

function getAmPm(date: Date): AmPm {
  return date.getHours() >= 12 ? "PM" : "AM";
}

function getHour12(date: Date): number {
  return date.getHours() % 12 || 12;
}

function clampDateTime(date: Date, minDate?: Date, maxDate?: Date): Date {
  let next = cloneDate(date);

  if (minDate && isBefore(next, minDate)) {
    next = cloneDate(minDate);
  }

  if (maxDate && isAfter(next, maxDate)) {
    next = cloneDate(maxDate);
  }

  return next;
}

export interface DateTimePickerProps {
  readonly value?: Date | undefined;
  readonly onChange?: ((date: Date | undefined) => void) | undefined;

  readonly disabled?: boolean | undefined;

  readonly minDate?: Date | undefined;
  readonly maxDate?: Date | undefined;

  readonly placeholder?: string | undefined;
  readonly className?: string | undefined;
  readonly nowAt?: Date | undefined;
  readonly valueText?: string | undefined;
  readonly showTime?: boolean | undefined;
  readonly hour24?: boolean | undefined;
  readonly weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined;
}

export function DateTimePicker({
  value,
  onChange,
  disabled = false,
  minDate,
  maxDate,
  placeholder,
  className,
  nowAt,
  valueText,
  showTime = true,
  hour24 = false,
  weekStartsOn,
}: DateTimePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [draftValue, setDraftValue] = React.useState<Date | undefined>(value);

  const [prevValue, setPrevValue] = React.useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    setDraftValue(value);
  }

  const placeholderText =
    placeholder ??
    (showTime
      ? hour24
        ? "MM/DD/YYYY HH:mm"
        : "MM/DD/YYYY hh:mm aa"
      : "MM/DD/YYYY");

  const valueFormat = showTime
    ? hour24
      ? "MM/dd/yyyy HH:mm"
      : "MM/dd/yyyy hh:mm aa"
    : "MM/dd/yyyy";
  const baseAt = React.useCallback((): Date => {
    if (draftValue) {
      return cloneDate(draftValue);
    }

    if (value) {
      return cloneDate(value);
    }

    if (nowAt) {
      return cloneDate(nowAt);
    }

    const now = new Date();

    if (minDate && isAfter(minDate, now)) {
      return cloneDate(minDate);
    }

    applyDefaultTime(now, undefined, !showTime);

    return now;
  }, [draftValue, value, nowAt, minDate, showTime]);

  const isDateTimeAllowed = React.useCallback(
    (date: Date): boolean => {
      if (minDate && isBefore(date, minDate)) {
        return false;
      }

      if (maxDate && isAfter(date, maxDate)) {
        return false;
      }

      return true;
    },
    [minDate, maxDate],
  );

  const commitValue = React.useCallback(
    (next: Date | undefined) => {
      if (!next) {
        setDraftValue(undefined);
        onChange?.(undefined);
        return;
      }

      const normalized = cloneDate(next);

      if (!isDateTimeAllowed(normalized)) {
        return;
      }

      setDraftValue(normalized);
      onChange?.(normalized);
    },
    [isDateTimeAllowed, onChange],
  );

  const handleDateSelect = React.useCallback(
    (selectedDate: Date | undefined) => {
      if (!selectedDate) {
        return;
      }

      const next = cloneDate(selectedDate);

      if (showTime) {
        const source = draftValue ?? value ?? nowAt;

        if (source) {
          next.setHours(source.getHours(), source.getMinutes(), 0, 0);
        } else {
          next.setHours(12, 0, 0, 0);
        }
      } else {
        applyDefaultTime(next, undefined, true);
      }

      if (!showTime) {
        // Judge a date-only pick by the calendar day, not the clock time.
        const day = startOfDay(next);
        if (minDate && isBefore(day, startOfDay(minDate))) return;
        if (maxDate && isAfter(day, startOfDay(maxDate))) return;
        const normalized = startOfDay(next);
        commitValue(normalized);
        setIsOpen(false);
        return;
      }

      const normalized = clampDateTime(next, minDate, maxDate);

      if (!isDateTimeAllowed(normalized)) {
        return;
      }

      commitValue(normalized);
    },
    [
      draftValue,
      value,
      nowAt,
      showTime,
      minDate,
      maxDate,
      isDateTimeAllowed,
      commitValue,
    ],
  );

  const handleTimeChange = React.useCallback(
    (type: TimeChangeType, rawValue: string) => {
      if (!showTime) {
        return;
      }

      const base = baseAt();

      let next: Date;

      if (type === "hour") {
        const hour = Number.parseInt(rawValue, 10);

        if (hour24) {
          if (Number.isNaN(hour) || hour < 0 || hour > 23) {
            return;
          }
          next = cloneDate(base);
          next.setHours(hour, next.getMinutes(), 0, 0);
        } else {
          if (Number.isNaN(hour) || hour < 1 || hour > 12) {
            return;
          }

          next = setHour12(base, hour, base.getHours() >= 12);
        }
      } else if (type === "minute") {
        const minute = Number.parseInt(rawValue, 10);

        if (Number.isNaN(minute) || minute < 0 || minute > 59) {
          return;
        }

        next = cloneDate(base);

        next.setMinutes(minute, 0, 0);
      } else {
        if (rawValue !== "AM" && rawValue !== "PM") {
          return;
        }

        next = setAmPm(base, rawValue);
      }

      if (!isDateTimeAllowed(next)) {
        return;
      }

      commitValue(next);
    },
    [showTime, hour24, baseAt, isDateTimeAllowed, commitValue],
  );

  const calendarDisabled = React.useMemo(() => {
    if (!minDate && !maxDate) {
      return undefined;
    }

    return (day: Date): boolean => {
      const dayStart = startOfDay(day);

      if (minDate && isBefore(dayStart, startOfDay(minDate))) {
        return true;
      }

      if (maxDate && isAfter(dayStart, startOfDay(maxDate))) {
        return true;
      }

      return false;
    };
  }, [minDate, maxDate]);

  // Only bound navigation when a bound exists; otherwise the calendar
  // stays unbounded (matching the validator).
  const startMonth = React.useMemo(() => {
    const anchor = minDate ?? nowAt;
    return anchor ? monthAt(anchor) : undefined;
  }, [minDate, nowAt]);

  const endMonth = React.useMemo(() => {
    if (maxDate) {
      return monthAt(maxDate);
    }

    return startMonth ? futureEndMonth(startMonth) : undefined;
  }, [maxDate, startMonth]);

  const defaultMonth = React.useMemo(() => {
    if (draftValue) {
      return monthAt(draftValue);
    }

    if (value) {
      return monthAt(value);
    }

    return startMonth ?? new Date();
  }, [draftValue, value, startMonth]);

  const selectedValue = draftValue ?? value;

  const selectedHour = selectedValue
    ? hour24
      ? selectedValue.getHours()
      : getHour12(selectedValue)
    : undefined;

  const selectedMinute = selectedValue?.getMinutes();

  const selectedAmPm = selectedValue ? getAmPm(selectedValue) : undefined;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          icon={<CalendarIcon className="h-4 w-4" />}
          className={cn(
            "w-full font-normal",
            !selectedValue && "text-muted-foreground",
            className,
          )}
          innerClassName="justify-start text-left"
          text={
            selectedValue ? (
              (valueText ?? format(selectedValue, valueFormat))
            ) : (
              <span>{placeholderText}</span>
            )
          }
        />
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0" align="start">
        <div className={showTime ? "sm:flex" : undefined}>
          <Calendar
            mode="single"
            selected={selectedValue}
            onSelect={handleDateSelect}
            disabled={calendarDisabled}
            captionLayout="dropdown"
            defaultMonth={defaultMonth}
            {...stripUndefined({ startMonth, endMonth, weekStartsOn })}
            autoFocus
          />

          {showTime ? (
            <div className="flex flex-col divide-y sm:h-[300px] sm:flex-row sm:divide-x sm:divide-y-0">
              <ScrollArea className="w-64 sm:w-auto">
                <div className="flex p-2 sm:flex-col">
                  {(hour24 ? HOURS_24 : HOURS).map((hour) => {
                    const isSelected = selectedHour === hour;

                    const candidate = !selectedValue
                      ? null
                      : hour24
                        ? (() => {
                            const next = cloneDate(selectedValue);
                            next.setHours(hour, next.getMinutes(), 0, 0);
                            return next;
                          })()
                        : setHour12(
                            selectedValue,
                            hour,
                            selectedValue.getHours() >= 12,
                          );

                    const isDisabled =
                      candidate !== null && !isDateTimeAllowed(candidate);

                    return (
                      <Button
                        key={hour}
                        type="button"
                        size="icon"
                        variant={isSelected ? "default" : "ghost"}
                        disabled={isDisabled}
                        aria-label={`Select ${hour} o'clock`}
                        aria-pressed={isSelected}
                        className="aspect-square shrink-0 sm:w-full"
                        onClick={() =>
                          handleTimeChange("hour", hour.toString())
                        }
                        text={hour.toString()}
                      />
                    );
                  })}
                </div>

                <ScrollBar orientation="horizontal" className="sm:hidden" />
              </ScrollArea>

              <ScrollArea className="w-64 sm:w-auto">
                <div className="flex p-2 sm:flex-col">
                  {MINUTES.map((minute) => {
                    const isSelected = selectedMinute === minute;

                    let isDisabled = false;

                    if (selectedValue) {
                      const candidate = cloneDate(selectedValue);

                      candidate.setMinutes(minute, 0, 0);

                      isDisabled = !isDateTimeAllowed(candidate);
                    }

                    return (
                      <Button
                        key={minute}
                        type="button"
                        size="icon"
                        variant={isSelected ? "default" : "ghost"}
                        disabled={isDisabled}
                        aria-label={`Select ${minute
                          .toString()
                          .padStart(2, "0")} minutes`}
                        aria-pressed={isSelected}
                        className="aspect-square shrink-0 sm:w-full"
                        onClick={() =>
                          handleTimeChange("minute", minute.toString())
                        }
                        text={minute.toString().padStart(2, "0")}
                      />
                    );
                  })}
                </div>

                <ScrollBar orientation="horizontal" className="sm:hidden" />
              </ScrollArea>
              {hour24 ? null : (
                <ScrollArea className="w-32 sm:w-auto">
                  <div className="flex p-2 sm:flex-col">
                    {AM_PM.map((ampm) => {
                      const isSelected = selectedAmPm === ampm;

                      let isDisabled = false;

                      if (selectedValue) {
                        const candidate = setAmPm(selectedValue, ampm);

                        isDisabled = !isDateTimeAllowed(candidate);
                      }

                      return (
                        <Button
                          key={ampm}
                          type="button"
                          size="icon"
                          variant={isSelected ? "default" : "ghost"}
                          disabled={isDisabled}
                          aria-label={`Select ${ampm}`}
                          aria-pressed={isSelected}
                          className="aspect-square shrink-0 sm:w-full"
                          onClick={() => handleTimeChange("ampm", ampm)}
                          text={ampm}
                        />
                      );
                    })}
                  </div>

                  <ScrollBar orientation="horizontal" className="sm:hidden" />
                </ScrollArea>
              )}
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
