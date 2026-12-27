"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";
import { Button } from "@hvelv/ui/components/button";
import { FileSpreadsheet } from "@hvelv/ui/components/icons";

interface FormatSectionProps {
  value: ExportFormat;
  onChange: (format: ExportFormat) => void;
}

export function FormatSection({ value, onChange }: FormatSectionProps) {
  const { t } = useLingui();

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium">
        <Trans>Select format</Trans>
      </h4>
      <div className="grid grid-cols-3 gap-2">
        <Button
          variant={value === "xlsx" ? "default" : "outline"}
          size="sm"
          className="justify-start"
          icon={<FileSpreadsheet className="h-4 w-4" />}
          text={t`Excel`}
          onClick={() => onChange("xlsx")}
        />
        <Button
          variant={value === "csv" ? "default" : "outline"}
          size="sm"
          className="justify-start"
          text={t`CSV`}
          onClick={() => onChange("csv")}
        />
        <Button
          variant={value === "json" ? "default" : "outline"}
          size="sm"
          className="justify-start"
          text={t`JSON`}
          onClick={() => onChange("json")}
        />
      </div>
    </div>
  );
}
