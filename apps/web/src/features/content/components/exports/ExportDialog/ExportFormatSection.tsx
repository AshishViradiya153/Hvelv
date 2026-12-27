"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";

import {
  exportFormatMessages,
  type ExportFormat,
} from "@/features/content/shared/exports/exportColumns.ts";

interface ExportFormatSectionProps {
  format: ExportFormat;
  onFormatChange: (format: ExportFormat) => void;
}

export function ExportFormatSection({
  format,
  onFormatChange,
}: ExportFormatSectionProps) {
  const { i18n, t } = useLingui();
  const label = (id: ExportFormat) => i18n._(exportFormatMessages[id]);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3
          id="export-format-heading"
          className="text-foreground text-sm font-medium"
        >
          {t`Format`}
        </h3>
        <Select
          value={format}
          onValueChange={(value) => onFormatChange(value as ExportFormat)}
        >
          <SelectTrigger
            aria-labelledby="export-format-heading"
            className="w-32"
          >
            <SelectValue>{label(format)}</SelectValue>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="xlsx">{label("xlsx")}</SelectItem>
            <SelectItem value="csv">{label("csv")}</SelectItem>
            <SelectItem value="json">{label("json")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}
