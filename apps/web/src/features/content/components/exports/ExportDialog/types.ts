import type { ReactNode } from "react";

import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { DatePreset } from "@/features/content/shared/exports/exportDatePresets.ts";

export type ColCatalog<T extends string> = {
  all: readonly T[];
  defaults: readonly T[];
  labels: Record<T, string>;
};

export type ExportDialogBaseProps = {
  onOpenChange: (open: boolean) => void;
  timezone: string;
  rowCount?: number | undefined;
};

export type ExportArgs<T extends string> = {
  format: ExportFormat;
  columns: T[];
  since?: string | undefined;
  until?: string | undefined;
};

export type Props<T extends string> = ExportDialogBaseProps & {
  title: ReactNode;
  columns: ColCatalog<T>;
  filterNote?: string | null | undefined;
  fallbackFilename: string;
  buildEndpoint: (args: ExportArgs<T>) => string;
  initialPreset?: DatePreset | undefined;
  initialRange?: { fromIso: string; toIso: string } | null | undefined;
};
