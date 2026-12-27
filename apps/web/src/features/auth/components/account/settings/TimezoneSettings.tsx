"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { format } from "date-fns";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";

import {
  DropdownSelect,
  type DropdownItemOption,
} from "@/components/common/forms/DropdownSelect";
import {
  usePersistFormatPreference,
  type FormatPrefKey,
} from "@/hooks/preferences/usePersistFormatPreference";
import { usePersistTimezone } from "@/hooks/preferences/usePersistTimezone";
import { detectedTzLabel } from "@/lib/constants/tzByLabel";
import { TZ_OPTIONS } from "@/lib/constants/tzOptions";
import { detectDateFormat, detectHour12 } from "@/lib/localization/formatPrefs";
import { detectTz } from "@/lib/localization/tz";

const PREVIEW_DATE = new Date(2026, 3, 15, 15, 30, 0);

function FormatPrefRow({
  prefKey,
  label,
  options,
  systemLabel,
}: {
  prefKey: FormatPrefKey;
  label: string;
  options: DropdownItemOption[];
  systemLabel: string;
}) {
  const { t } = useLingui();
  const { currentValue, changeValue, busy, systemValue } =
    usePersistFormatPreference(prefKey);

  const pinnedOptions: DropdownItemOption[] = useMemo(
    () => [
      {
        value: systemValue,
        label: t`System settings`,
        triggerLabel: systemLabel,
        description: systemLabel,
        keywords: [systemValue, "system", systemLabel],
      },
    ],
    [systemLabel, systemValue, t],
  );

  return (
    <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
      <div className="col-span-4 flex flex-col gap-2">
        <span className="text-sm font-medium">{label}</span>
      </div>
      <div className="col-span-8 flex flex-col items-start gap-1">
        <DropdownSelect
          value={currentValue}
          placeholder={label}
          pinnedOptions={pinnedOptions}
          options={options}
          disabled={busy}
          triggerClassName="w-full w-auto"
          onValueChange={(v) => {
            if (v == null) return;
            void changeValue(v);
          }}
        />
      </div>
    </div>
  );
}

export function TimezoneSettings() {
  const { t } = useLingui();
  const { currentTimezoneValue, changeTimezone, busy, systemValue } =
    usePersistTimezone({ showSuccessToast: true });

  const systemZoneLabel = detectedTzLabel();

  const pinnedOptions: DropdownItemOption[] = useMemo(
    () => [
      {
        value: systemValue,
        label: t`System settings`,
        triggerLabel: systemZoneLabel,
        description: systemZoneLabel,
        keywords: [systemValue, "system", detectTz(), systemZoneLabel],
      },
    ],
    [systemZoneLabel, systemValue, t],
  );

  const zoneOptions: DropdownItemOption[] = useMemo(
    () =>
      TZ_OPTIONS.map((opt) => ({
        value: opt.value,
        label: opt.label,
        keywords: [opt.value, opt.label],
      })),
    [],
  );

  const dateFormatOptions: DropdownItemOption[] = useMemo(() => {
    const monthFirstPreview = format(PREVIEW_DATE, "MM/dd/yyyy");
    const dayFirstPreview = format(PREVIEW_DATE, "dd/MM/yyyy");
    const yearFirstPreview = format(PREVIEW_DATE, "yyyy-MM-dd");
    return [
      {
        value: "month-first",
        label: t`Month/day/year (${monthFirstPreview})`,
      },
      {
        value: "day-first",
        label: t`Day/month/year (${dayFirstPreview})`,
      },
      {
        value: "year-first",
        label: t`Year/month/day (${yearFirstPreview})`,
      },
    ];
  }, [t]);

  const detectedDateFormat = detectDateFormat();
  const detectedDateLabel =
    detectedDateFormat === "day-first"
      ? format(PREVIEW_DATE, "dd/MM/yyyy")
      : detectedDateFormat === "year-first"
        ? format(PREVIEW_DATE, "yyyy-MM-dd")
        : format(PREVIEW_DATE, "MM/dd/yyyy");
  const detectedHour12 = detectHour12();

  const timeFormatOptions: DropdownItemOption[] = useMemo(() => {
    const hour12Preview = format(PREVIEW_DATE, "hh:mm aa");
    const hour24Preview = format(PREVIEW_DATE, "HH:mm");
    return [
      {
        value: "hour12",
        label: t`12-hour (${hour12Preview})`,
      },
      { value: "hour24", label: t`24-hour (${hour24Preview})` },
    ];
  }, [t]);

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Time zone</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>
            Choose the time zone used for dates, analytics, and exports across
            the dashboard.
          </Trans>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">
              <Trans>Time zone</Trans>
            </span>
          </div>
          <div className="col-span-8 flex flex-col items-start gap-1">
            <DropdownSelect
              value={currentTimezoneValue}
              placeholder={t`Select time zone`}
              pinnedOptions={pinnedOptions}
              options={zoneOptions}
              disabled={busy}
              showSearch
              searchPlaceholder={t`Search time zones…`}
              triggerClassName="w-full w-auto"
              onValueChange={(v) => {
                if (v == null) return;
                void changeTimezone(v);
              }}
            />
          </div>
        </div>
        <FormatPrefRow
          prefKey="dateFormat"
          label={t`Date format`}
          options={dateFormatOptions}
          systemLabel={detectedDateLabel}
        />
        <FormatPrefRow
          prefKey="timeFormat"
          label={t`Time format`}
          options={timeFormatOptions}
          systemLabel={
            detectedHour12
              ? format(PREVIEW_DATE, "hh:mm aa")
              : format(PREVIEW_DATE, "HH:mm")
          }
        />
      </CardContent>
    </Card>
  );
}
