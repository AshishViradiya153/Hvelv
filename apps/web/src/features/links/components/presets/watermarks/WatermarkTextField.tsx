"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { FormControl } from "@hvelv/ui/components/form";
import { cn } from "@hvelv/ui/lib/utils";

import { WATERMARK_PLACEHOLDER_OPT } from "../form/linkPresetFormOptions";

interface WatermarkTextFieldProps extends Omit<
  React.ComponentProps<"input">,
  "value" | "onChange" | "id"
> {
  value: string;
  onChange: (value: string) => void;
}

export function WatermarkTextField({
  value,
  onChange,
  className,
  disabled,
  placeholder,
  ref,
  ...inputProps
}: WatermarkTextFieldProps & {
  ref?: React.Ref<HTMLInputElement> | undefined;
}) {
  const { t } = useLingui();

  const handleInsertPlaceholder = (placeholderValue: string) => {
    onChange((value || "") + placeholderValue);
  };

  return (
    <div className="bg-background border-input overflow-hidden rounded-md border shadow-xs">
      <FormControl>
        <input
          ref={ref}
          type="text"
          data-slot="input"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(
            "placeholder:text-muted-foreground flex h-9 w-full min-w-0 rounded-none rounded-t-md border-0 bg-transparent px-3 py-1 text-sm shadow-none outline-none",
            "focus-visible:ring-ring/80 focus-visible:ring-1",
            "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...inputProps}
        />
      </FormControl>
      <div
        className="border-input bg-muted/40 border-t px-3 py-2"
        data-agent-watermark-insert-footer
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="text-muted-foreground shrink-0 text-xs"
            data-agent-watermark-insert-label
          >
            <Trans>Insert:</Trans>
          </span>
          {WATERMARK_PLACEHOLDER_OPT.map((option) => (
            <Badge
              key={option.value}
              variant="outline"
              className="text-foreground hover:bg-muted cursor-pointer transition-colors"
              onClick={() => handleInsertPlaceholder(option.value)}
            >
              {t(option.label)}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}
