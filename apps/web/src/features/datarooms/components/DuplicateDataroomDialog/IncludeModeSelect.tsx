"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";

import type { IncludeMode } from "./useDuplicateDataroomDialog";

type Props = {
  value: IncludeMode;
  labels: Record<IncludeMode, string>;
  disabled?: boolean | undefined;
  onChange: (mode: IncludeMode) => void;
};

export function IncludeModeSelect({
  value,
  labels,
  disabled,
  onChange,
}: Props) {
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v as IncludeMode)}
      {...(disabled !== undefined ? { disabled } : {})}
    >
      <SelectTrigger className="w-32">
        <SelectValue>{labels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value="recommended">{labels.recommended}</SelectItem>
        <SelectItem value="all">{labels.all}</SelectItem>
        <SelectItem value="custom">{labels.custom}</SelectItem>
      </SelectContent>
    </Select>
  );
}
