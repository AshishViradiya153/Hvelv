"use client";

import type { ReactNode } from "react";

import { Button, type ButtonProps } from "@hvelv/ui/components/button";
import { isTexturedVariant } from "@hvelv/ui/components/buttonVariants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronDown } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

type ActionSplitButtonProps = {
  primary: Omit<ButtonProps, "className" | "variant" | "size" | "disabled">;
  variant?: ButtonProps["variant"] | undefined;
  size?: ButtonProps["size"] | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  showMenu?: boolean | undefined;
  menuAriaLabel: string;
  menuContent: ReactNode;
};

// Chevron must not draw a second edge.
function isBorderedVariant(variant: ButtonProps["variant"] | undefined) {
  return variant === "ghost" || isTexturedVariant(variant ?? null);
}

export function ActionSplitButton({
  primary,
  variant,
  size,
  disabled,
  className,
  showMenu = true,
  menuAriaLabel,
  menuContent,
}: ActionSplitButtonProps) {
  if (!showMenu) {
    return (
      <Button
        {...primary}
        variant={variant}
        size={size}
        disabled={disabled}
        className={className}
      />
    );
  }

  const bordered = isBorderedVariant(variant);

  return (
    <div className="inline-flex items-stretch rounded-md shadow-xs [&_button]:shadow-none">
      <Button
        {...primary}
        variant={variant}
        size={size}
        disabled={disabled}
        className={cn("rounded-r-none", bordered && "border-r-0")}
        innerClassName="rounded-r-none"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={variant}
            size="icon"
            className={cn(
              "rounded-l-none border-l",
              !bordered && "border-foreground/15",
            )}
            innerClassName="rounded-l-none"
            aria-label={menuAriaLabel}
            disabled={disabled}
            icon={<ChevronDown className="h-4 w-4" />}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-64">
          {menuContent}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
