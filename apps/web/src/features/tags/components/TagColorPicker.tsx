"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Check, X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { TAG_COLORS } from "@/lib/constants/tagColors";

interface TagColorPickerProps {
  value?: string | null | undefined;
  onValueChange: (value: string | null) => void;
  disabled?: boolean | undefined;
  compact?: boolean | undefined;
}

export function TagColorPicker({
  value,
  onValueChange,
  disabled = false,
  compact = false,
}: TagColorPickerProps) {
  const { t, i18n } = useLingui();
  const isNoColorSelected = !value;
  const swatchClass = compact ? "h-7 w-7" : "h-10 w-10";
  const checkClass = compact ? "h-3 w-3" : "h-4 w-4";

  return (
    <div className="space-y-2">
      <div
        className={
          compact ? "grid grid-cols-7 gap-1.5" : "grid grid-cols-8 gap-2"
        }
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => onValueChange(null)}
          className={cn(
            "relative flex items-center justify-center rounded-md border-2 transition-all",
            swatchClass,
            "hover:scale-110 hover:ring-2 hover:ring-offset-2",
            "bg-muted border-dashed",
            isNoColorSelected
              ? "border-foreground ring-2 ring-offset-2"
              : "border-strong hover:border-foreground-muted",
            disabled && "cursor-not-allowed opacity-50",
          )}
          aria-label={t`No color`}
          aria-pressed={isNoColorSelected}
          title={t`No color`}
        >
          {isNoColorSelected && (
            <X className={cn("text-muted-foreground", checkClass)} />
          )}
        </button>
        {TAG_COLORS.map((color) => {
          const isSelected = value?.toLowerCase() === color.value.toLowerCase();
          const colorLabel = i18n._(color.label);
          return (
            <button
              key={color.value}
              type="button"
              disabled={disabled}
              onClick={() => onValueChange(color.value)}
              className={cn(
                "relative flex items-center justify-center rounded-md border-2 transition-all",
                swatchClass,
                "hover:scale-110 hover:ring-2 hover:ring-offset-2",
                isSelected
                  ? "border-foreground ring-2 ring-offset-2"
                  : "border-strong hover:border-foreground-muted",
                disabled && "cursor-not-allowed opacity-50",
              )}
              style={{ backgroundColor: color.value }}
              aria-label={t`Select ${colorLabel} color`}
              aria-pressed={isSelected}
              title={colorLabel}
            >
              {isSelected && (
                <Check
                  className={cn(
                    "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]",
                    checkClass,
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
      {!compact && value ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onValueChange(null)}
            disabled={disabled}
            text={t`Clear color`}
          />
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <div
              className="border-strong size-4 rounded-full border"
              style={{ backgroundColor: value }}
            />
            <span className="font-mono">{value}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
