"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { formatInTimeZone } from "date-fns-tz";
import type { Control, FieldValues, Path } from "react-hook-form";

import { Button } from "@hvelv/ui/components/button";
import { DateTimePicker } from "@hvelv/ui/components/dateTimePicker";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";

import { usePickerAtBounds } from "@/hooks/preferences/usePickerAtBounds";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";
import { dateTimePattern } from "@/lib/localization/formatPrefs";
import { utcFromPickerAt, utcToPickerAt } from "@/lib/localization/pickerShift";
import { tzAbbrev } from "@/lib/localization/tz";

interface DateTimeFieldProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  hideLabel?: boolean | undefined;
  placeholder?: string | undefined;
  description?: string | undefined;
  tooltip?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  minDate?: Date | undefined;
  maxDate?: Date | undefined;
  minDateError?: string | undefined;
  maxDateError?: string | undefined;
}

export function DateTimeField<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  label,
  hideLabel = false,
  placeholder,
  description,
  tooltip,
  disabled = false,
  className,
  minDate,
  maxDate,
  minDateError,
  maxDateError,
}: DateTimeFieldProps<TFieldValues>) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const { hour12, weekStartsOn, dateFormat } = useUserFormatPrefs();
  const { minAt, maxAt, nowAt } = usePickerAtBounds(timeZone, minDate, maxDate);
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const instant = field.value ? new Date(field.value) : undefined;
        const at = instant ? utcToPickerAt(instant, timeZone) : undefined;

        const handleChange = (nextAt: Date | undefined) => {
          if (!nextAt) {
            setValidationError(null);
            field.onChange(undefined);
            return;
          }

          const utc = utcFromPickerAt(nextAt, timeZone);

          if (minDate && utc < minDate) {
            setValidationError(minDateError ?? t`Date must be in the future`);
            return;
          }

          if (maxDate && utc > maxDate) {
            setValidationError(
              maxDateError ?? t`Date is too far in the future`,
            );
            return;
          }

          setValidationError(null);
          field.onChange(utc.toISOString());
        };

        const summaryText = instant
          ? formatInTimeZone(
              instant,
              timeZone,
              `${
                dateFormat === "day-first"
                  ? "d MMMM yyyy"
                  : dateFormat === "year-first"
                    ? "yyyy MMMM d"
                    : "MMMM d, yyyy"
              } ${hour12 ? "h:mm aa" : "HH:mm"}`,
            )
          : undefined;

        const valueText = instant
          ? formatInTimeZone(
              instant,
              timeZone,
              dateTimePattern(dateFormat, hour12),
            )
          : undefined;

        return (
          <FormItem className={className}>
            <div className="flex items-center gap-1.5">
              {hideLabel ? null : <FormLabel>{label}</FormLabel>}
              {(tooltip || description) && (
                <InfoIcon content={tooltip || description || ""} />
              )}
            </div>
            <div className="flex flex-col space-y-1">
              <FormControl>
                <DateTimePicker
                  value={at}
                  onChange={handleChange}
                  disabled={disabled}
                  minDate={minAt}
                  maxDate={maxAt}
                  nowAt={nowAt}
                  valueText={valueText}
                  hour24={!hour12}
                  weekStartsOn={weekStartsOn}
                  placeholder={placeholder ?? t`Pick date and time`}
                />
              </FormControl>
              {validationError ? (
                <p className="text-destructive text-xs">{validationError}</p>
              ) : null}
              {field.value ? (
                <div className="flex w-full items-center justify-between gap-x-2">
                  {instant && !validationError ? (
                    <p className="text-muted-foreground min-w-0 truncate text-xs">
                      {summaryText}
                      <span className="text-muted-foreground">
                        {" • "}
                        {tzAbbrev(instant, timeZone)}
                      </span>
                    </p>
                  ) : (
                    <span className="min-w-0 flex-1" />
                  )}
                  <Button
                    type="button"
                    variant="link"
                    onClick={() => handleChange(undefined)}
                    className="text-muted-foreground hover:text-foreground h-auto shrink-0 p-0 text-xs underline"
                    disabled={disabled}
                    text={t`Clear`}
                  />
                </div>
              ) : null}
            </div>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
