"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { EXPORT_FORMATS } from "@hvelv/shared/lib/exportFormat";
import { ChevronDown, FileSpreadsheet } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import {
  exportFormatMessages,
  type ExportFormat,
} from "@/features/content/shared/exports/exportColumns";

const EXPORT_TRIGGER_CLASS =
  "h-7 w-auto shrink-0 gap-1 space-x-0 rounded-md border border-border/70 bg-muted/40 px-2 py-0 text-xs font-medium text-foreground shadow-xs hover:bg-muted/60 data-[state=open]:bg-muted/60 [&_svg]:size-3.5";

function ExportFormatTriggerContent({
  label,
  icon,
}: {
  label: string;
  icon: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 [&_svg]:size-3.5">
      {icon}
      <span>{label}</span>
      <ChevronDown className="text-muted-foreground opacity-60" />
    </div>
  );
}

interface ExportFormatSelectProps<T extends string> {
  options: DropdownOption[];
  onExport: (format: T) => void;
  label: string;
  icon: ReactNode;
  disabled?: boolean | undefined;
  contentAlign?: "start" | "center" | "end" | undefined;
  tooltip?: string | undefined;
}

function ExportFormatSelect<T extends string>({
  options,
  onExport,
  label,
  icon,
  disabled,
  contentAlign = "end",
  tooltip,
}: ExportFormatSelectProps<T>) {
  const handleValueChange = useCallback(
    (value: string | null) => {
      if (
        !value ||
        !options.some((option) => "value" in option && option.value === value)
      )
        return;
      onExport(value as T);
    },
    [onExport, options],
  );

  const select = (
    <span className="inline-flex w-auto shrink-0">
      <DropdownSelect
        value={null}
        placeholder={label}
        options={options}
        disabled={disabled}
        showSearch={false}
        showChevron={false}
        contentAlign={contentAlign}
        menuLabel={label}
        triggerClassName={EXPORT_TRIGGER_CLASS}
        renderTrigger={() => (
          <ExportFormatTriggerContent label={label} icon={icon} />
        )}
        onValueChange={handleValueChange}
      />
    </span>
  );

  if (!tooltip) {
    return select;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{select}</span>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function IndexExportFormatSelect({
  onExport,
  label,
  disabled,
  contentAlign,
  tooltip,
}: {
  onExport: (format: ExportFormat) => void;
  label?: string | undefined;
  disabled?: boolean | undefined;
  contentAlign?: "start" | "center" | "end" | undefined;
  tooltip?: string | undefined;
}) {
  const { i18n, t } = useLingui();
  const resolvedLabel = label ?? t`Index`;

  const options = useMemo(
    (): DropdownOption[] =>
      EXPORT_FORMATS.map((format) => ({
        value: format,
        label: i18n._(exportFormatMessages[format]),
      })),
    [i18n],
  );

  return (
    <ExportFormatSelect<ExportFormat>
      options={options}
      onExport={onExport}
      label={resolvedLabel}
      icon={<FileSpreadsheet />}
      disabled={disabled}
      contentAlign={contentAlign}
      tooltip={tooltip}
    />
  );
}
