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

import { usePickerAtBounds } from "@/hooks/preferences/usePickerAtBounds";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";
import { datePattern } from "@/lib/localization/formatPrefs";
import {
  pickerDayKey,
  pickerDayUtc,
  utcToPickerAt,
} from "@/lib/localization/pickerShift";
import { zonedDateKey } from "@/lib/localization/tz";

interface DateFieldProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label?: string | undefined;
  hideLabel?: boolean | undefined;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  minDate?: Date | undefined;
  maxDate?: Date | undefined;
  minDateError?: string | undefined;
  maxDateError?: string | undefined;
  onSaved?: ((iso: string | undefined) => void) | undefined;
}

export function DateField<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  label,
  hideLabel = false,
  placeholder,
  disabled = false,
  className,
  minDate,
  maxDate,
  minDateError,
  maxDateError,
  onSaved,
}: DateFieldProps<TFieldValues>) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const { weekStartsOn, dateFormat } = useUserFormatPrefs();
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
            onSaved?.(undefined);
            return;
          }

          const utc = pickerDayUtc(nextAt, timeZone);

          // Compare calendar days, not instants (bound may carry midday time).
          const pickedKey = pickerDayKey(nextAt);
          if (minDate && pickedKey < zonedDateKey(minDate, timeZone)) {
            setValidationError(
              minDateError ?? t`Date must be on or after the minimum`,
            );
            return;
          }

          if (maxDate && pickedKey > zonedDateKey(maxDate, timeZone)) {
            setValidationError(
              maxDateError ?? t`Date must be on or before the maximum`,
            );
            return;
          }

          const iso = utc.toISOString();
          setValidationError(null);
          field.onChange(iso);
          onSaved?.(iso);
        };

        const valueText = instant
          ? formatInTimeZone(instant, timeZone, datePattern(dateFormat))
          : undefined;

        return (
          <FormItem className={className}>
            {hideLabel || !label ? null : <FormLabel>{label}</FormLabel>}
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
                  showTime={false}
                  weekStartsOn={weekStartsOn}
                  placeholder={placeholder ?? t`Pick a date`}
                />
              </FormControl>
              {validationError ? (
                <p className="text-destructive text-xs">{validationError}</p>
              ) : null}
              {field.value ? (
                <Button
                  type="button"
                  variant="link"
                  onClick={() => handleChange(undefined)}
                  className="text-muted-foreground hover:text-foreground h-auto p-0 text-xs underline"
                  disabled={disabled}
                  text={t`Clear`}
                />
              ) : null}
            </div>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
