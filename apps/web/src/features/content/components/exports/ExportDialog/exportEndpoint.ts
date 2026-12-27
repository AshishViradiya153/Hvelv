import {
  baseExportParams,
  setExportDateParams,
} from "@/features/content/shared/exports/downloadExport.ts";

import type { ExportArgs } from "./types";

export type ExportEndpointOptions = {
  timezone: string;
  path: string;
  /** The query keys the date range travels under. */
  dateKeys: { start: string; end: string };
  /** The filters this export adds on top of the common ones. */
  extra?: ((params: URLSearchParams) => void) | undefined;
};

/** One wire format per format/columns/timezone/range; only extra filters differ. */
export function exportEndpoint<T extends string>(
  args: ExportArgs<T>,
  options: ExportEndpointOptions,
): string {
  const params = baseExportParams(args.format, args.columns, options.timezone);
  setExportDateParams(
    params,
    args.since,
    args.until,
    options.dateKeys.start,
    options.dateKeys.end,
  );
  options.extra?.(params);
  return `${options.path}?${params}`;
}
