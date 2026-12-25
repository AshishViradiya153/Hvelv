"use client";

import type * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { Switch as SwitchPrimitive } from "radix-ui";

import { stripUndefined } from "../lib/stripUndefined";
import { cn } from "../lib/utils";
import { switchVariants } from "./switchVariants";

const SIZES = {
  sm: { TRACK_WIDTH: 26, THUMB_SIZE: 14, ICON: "[&_svg]:size-2" },
  md: { TRACK_WIDTH: 32, THUMB_SIZE: 16, ICON: "[&_svg]:size-2.5" },
  lg: { TRACK_WIDTH: 48, THUMB_SIZE: 24, ICON: "[&_svg]:size-3.5" },
};

interface SwitchProps
  extends
    Omit<React.ComponentProps<typeof SwitchPrimitive.Root>, "size">,
    Omit<VariantProps<typeof switchVariants>, "isDisabled"> {
  readonly thumbIcon?: React.ReactNode | undefined;
}

function Switch({
  className,
  size = "md",
  disabled: propDisabled,
  thumbIcon,
  checked,
  defaultChecked,
  onCheckedChange,
  ...props
}: SwitchProps) {
  const sizeKey = size || "md";
  const { TRACK_WIDTH, THUMB_SIZE, ICON } = SIZES[sizeKey];

  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        switchVariants({
          size,
          isDisabled: !!propDisabled,
        }),
        className,
      )}
      {...stripUndefined({
        checked,
        defaultChecked,
        onCheckedChange,
        disabled: propDisabled,
      })}
      {...props}
    >
      <SwitchPrimitive.Thumb asChild>
        <span
          data-slot="switch-thumb"
          className={cn(
            "bg-background dark:bg-foreground text-foreground dark:text-background",
            "ring-border/20 dark:ring-primary/20 pointer-events-none absolute top-1/2 left-0 flex items-center justify-center overflow-hidden rounded-full ring-1",
            "translate-x-0 transition-transform duration-200 data-[state=checked]:translate-x-(--switch-thumb-x)",
          )}
          style={
            {
              "--switch-thumb-x": `${TRACK_WIDTH - THUMB_SIZE - 2}px`,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
              minWidth: THUMB_SIZE,
              marginTop: -THUMB_SIZE / 2,
            } as React.CSSProperties
          }
        >
          {thumbIcon ? (
            <span
              className={cn(
                "flex size-full items-center justify-center [&_svg]:shrink-0",
                "opacity-90",
                ICON,
              )}
            >
              {thumbIcon}
            </span>
          ) : null}
        </span>
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
