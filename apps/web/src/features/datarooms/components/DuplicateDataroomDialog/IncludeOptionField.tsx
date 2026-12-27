"use client";

import { Checkbox } from "@hvelv/ui/components/checkbox";

import { PowerIcon } from "@/features/billing";

import type { IncludeOption } from "./useDuplicateDataroomDialog";

type Props = {
  option: IncludeOption;
  checked: boolean;
  disabled?: boolean | undefined;
  onToggle: (next: boolean) => void;
};

export function IncludeOptionField({
  option,
  checked,
  disabled,
  onToggle,
}: Props) {
  const id = `dup-include-${option.key}`;
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-2 py-0.5"
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => {
          const next = v === true;
          onToggle(next);
        }}
        className="mt-0.5"
      />
      <span className="min-w-0">
        <span className="text-foreground flex items-center gap-1.5 text-xs leading-snug">
          {option.label}
          {option.locked ? (
            <PowerIcon className="size-3 shrink-0 opacity-70" />
          ) : null}
        </span>
        {option.hint ? (
          <span className="text-muted-foreground block text-xs leading-snug">
            {option.hint}
          </span>
        ) : null}
      </span>
    </label>
  );
}
