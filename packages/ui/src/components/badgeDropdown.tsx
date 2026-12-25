"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";

import { ChevronDown, Lock } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Badge } from "./badge";
import { badgeVariants } from "./badgeVariants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdownMenu";

export type BadgeDropdownVariant = NonNullable<
  VariantProps<typeof badgeVariants>["variant"]
>;

export interface BadgeDropdownOption<T extends string> {
  label: string;
  value: T;
  variant?: BadgeDropdownVariant | undefined;
}

export interface BadgeDropdownProps<T extends string> {
  readonly value: T;
  readonly options: BadgeDropdownOption<T>[];
  readonly onValueChange: (value: T) => void;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly badgeClassName?: string | undefined;
  readonly badgeVariant?: BadgeDropdownVariant | undefined;
  readonly align?: "start" | "center" | "end" | undefined;
  readonly disabledIcon?: React.ReactNode | undefined;
  readonly dropdownIcon?: React.ReactNode | undefined;
}

export function BadgeDropdown<T extends string>({
  value,
  options,
  onValueChange,
  disabled = false,
  className,
  badgeClassName,
  badgeVariant = "outline",
  align = "center",
  disabledIcon = <Lock className="h-3 w-3" />,
  dropdownIcon = <ChevronDown className="h-3 w-3" />,
}: BadgeDropdownProps<T>) {
  const selectedOption = options.find((opt) => opt.value === value);
  const variant = selectedOption?.variant ?? badgeVariant;

  if (disabled) {
    return (
      <div className={cn("flex items-center justify-center", className)}>
        <Badge
          variant={variant}
          className={cn("inline-flex items-center gap-1.5", badgeClassName)}
        >
          <span className="shrink-0">{selectedOption?.label || value}</span>
          {disabledIcon && (
            <span className="text-muted-foreground flex shrink-0 items-center opacity-70">
              {disabledIcon}
            </span>
          )}
        </Badge>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center justify-center", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="focus:ring-ring inline-flex cursor-pointer items-center rounded-sm transition-opacity hover:opacity-80 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            aria-label={`Change ${selectedOption?.label ?? value}`}
          >
            <Badge
              variant={variant}
              className={cn(
                "pointer-events-none inline-flex items-center gap-1.5",
                badgeClassName,
              )}
            >
              <span className="shrink-0">{selectedOption?.label || value}</span>
              {dropdownIcon && (
                <span className="text-muted-foreground flex shrink-0 items-center opacity-70">
                  {dropdownIcon}
                </span>
              )}
            </Badge>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align}>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.value}
              onClick={(e) => {
                e.preventDefault();
                if (option.value !== value) {
                  onValueChange(option.value);
                }
              }}
            >
              {option.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
