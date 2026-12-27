import { useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { isAbortError } from "@hvelv/shared/lib/abort";
import type { DateRange } from "@hvelv/ui/components/calendar";

import {
  exportErrorMessage,
  isNoExport,
  saveExportFile,
} from "@/features/content/shared/exports/downloadExport.ts";
import {
  colsForMode,
  type ColMode,
  type ExportFormat,
} from "@/features/content/shared/exports/exportColumns.ts";
import {
  DEFAULT_DATE_PRESET,
  presetBounds,
  presetLabels,
  rangeLabel,
  resolveExportRange,
  type DatePreset,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import { orgFetch } from "@/lib/fetcher";
import { pickerFromUtc, utcFromPicker } from "@/lib/localization/pickerUtc";
import { tzAbbrev } from "@/lib/localization/tz";

import type { Props } from "./types";

export function useExportDialog<T extends string>({
  onOpenChange,
  timezone,
  columns: catalog,
  fallbackFilename,
  buildEndpoint,
  initialPreset = DEFAULT_DATE_PRESET,
  initialRange = null,
  rowCount: knownRowCount,
}: Props<T>) {
  const { t, i18n } = useLingui();
  const alive = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  const [preset, setPreset] = useState<DatePreset>(() =>
    initialPreset === "custom" && !(initialRange?.fromIso && initialRange.toIso)
      ? DEFAULT_DATE_PRESET
      : initialPreset,
  );
  const [customRange, setCustomRange] = useState<DateRange | undefined>(() => {
    if (!initialRange?.fromIso || !initialRange.toIso) return undefined;
    return pickerFromUtc(initialRange.fromIso, initialRange.toIso, timezone);
  });
  const [colMode, setColMode] = useState<ColMode>("default");
  const [customCols, setCustomCols] = useState<T[]>(() => [
    ...catalog.defaults,
  ]);
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [busy, setBusy] = useState(false);
  const [colError, setColError] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const presetNames = useMemo(
    (): Record<DatePreset, string> => ({
      today: t`Today`,
      current_month: t`Current month`,
      last_month: t`Last month`,
      last_7_days: t`Last 7 days`,
      last_14_days: t`Last 14 days`,
      last_30_days: t`Last 30 days`,
      last_4_weeks: t`Last 4 weeks`,
      all: t`All`,
      custom: t`Custom`,
    }),
    [t],
  );

  const colModeLabels = useMemo(
    (): Record<ColMode, string> => ({
      default: t`Default`,
      all: t`All columns`,
      custom: t`Custom`,
    }),
    [t],
  );

  const sideLabels = useMemo(
    () => presetLabels(timezone, i18n.locale),
    [timezone, i18n.locale],
  );
  const zoneAbbrev = useMemo(() => tzAbbrev(new Date(), timezone), [timezone]);
  const selected = useMemo(() => new Set(customCols), [customCols]);

  const customLabel = useMemo(() => {
    if (!customRange?.from) return null;
    const picked = utcFromPicker(customRange, timezone);
    if (!picked) return null;
    return rangeLabel(
      { start: new Date(picked.fromIso), end: new Date(picked.toIso) },
      timezone,
      i18n.locale,
    );
  }, [customRange, timezone, i18n.locale]);

  const summaryRangeLabel = useMemo(() => {
    if (preset === "all") return t`All time`;
    if (preset === "custom") return customLabel ?? t`Custom range`;
    return (
      rangeLabel(presetBounds(preset, timezone), timezone, i18n.locale) ??
      presetNames[preset]
    );
  }, [preset, customLabel, timezone, presetNames, t, i18n.locale]);

  // The count the list knows belongs to the list's range, not necessarily to the dialog's initial
  // selection. Show it only while the selected range is that same window.
  const rowCount = useMemo(() => {
    if (knownRowCount == null) return null;
    // "All" sends no range, so it only matches an unbounded list.
    if (preset === "all") return initialRange ? null : knownRowCount;
    if (!initialRange) return null;
    const selected = resolveExportRange(
      preset,
      timezone,
      customRange ? utcFromPicker(customRange, timezone) : null,
    );
    if (!selected.since || !selected.until) return null;
    const sameSince =
      new Date(selected.since).getTime() ===
      new Date(initialRange.fromIso).getTime();
    const sameUntil =
      new Date(selected.until).getTime() ===
      new Date(initialRange.toIso).getTime();
    return sameSince && sameUntil ? knownRowCount : null;
  }, [knownRowCount, preset, customRange, initialRange, timezone]);

  const canExport =
    (colMode !== "custom" || customCols.length > 0) &&
    (preset !== "custom" || Boolean(customRange?.from)) &&
    // A known empty result would only come back as a 422.
    (rowCount == null || rowCount > 0);

  function applyColMode(mode: ColMode) {
    setColMode(mode);
    setColError(false);
    if (mode === "default") setCustomCols([...catalog.defaults]);
    else if (mode === "all") setCustomCols([...catalog.all]);
  }

  function toggleCol(col: T) {
    setColError(false);
    setCustomCols((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
    );
  }

  function handleOpenChange(next: boolean) {
    if (!next && busy) abortRef.current?.abort();
    onOpenChange(next);
  }

  function onExport() {
    if (!timezone.trim()) {
      toast.error(t`Time zone is required to export`);
      return;
    }

    const columns = colsForMode(
      colMode,
      catalog.all,
      catalog.defaults,
      customCols,
    );
    if (columns.length === 0) {
      setColError(true);
      return;
    }

    let customIso: { fromIso: string; toIso: string } | null = null;
    if (preset === "custom") {
      const picked = customRange ? utcFromPicker(customRange, timezone) : null;
      if (!picked) {
        toast.error(t`Please select a custom date range`);
        return;
      }
      customIso = picked;
    }

    const { since, until } = resolveExportRange(preset, timezone, customIso);
    const endpoint = buildEndpoint({ format, columns, since, until });

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setBusy(true);
    toast.promise(
      (async () => {
        try {
          const res = await orgFetch(endpoint, {
            method: "GET",
            signal: ac.signal,
          });
          if (!res.ok) {
            const body: unknown = await res.json().catch(() => ({}));
            throw new Error(
              isNoExport(body)
                ? t`No data to export`
                : exportErrorMessage(body, t`Export failed`),
            );
          }

          const { truncated, maxRows } = await saveExportFile(
            res,
            `${fallbackFilename}.${format}`,
          );
          if (!alive.current) return t`Download started`;
          onOpenChange(false);
          return truncated
            ? t`Download started. Capped at ${maxRows} rows. Narrow the date range or filters to export more.`
            : t`Download started`;
        } finally {
          if (abortRef.current === ac) abortRef.current = null;
          if (alive.current) setBusy(false);
        }
      })(),
      {
        loading: t`Preparing export…`,
        success: (msg) => msg,
        error: (e) =>
          isAbortError(e)
            ? t`Export cancelled`
            : e instanceof Error
              ? e.message
              : t`Export failed`,
      },
    );
  }

  const zoneLabel =
    zoneAbbrev !== timezone ? `${zoneAbbrev} · ${timezone}` : timezone;

  return {
    preset,
    setPreset,
    customRange,
    setCustomRange,
    colMode,
    applyColMode,
    format,
    setFormat,
    toggleCol,
    selected,
    busy,
    colError,
    presetNames,
    colModeLabels,
    sideLabels,
    customLabel,
    zoneLabel,
    summaryRangeLabel,
    rowCount,
    canExport,
    handleOpenChange,
    onExport,
  };
}
