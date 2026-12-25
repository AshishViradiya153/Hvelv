"use client";

import type * as React from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";

import { cn } from "../lib/utils";
import { Hitbox } from "./hitbox";

type CheckboxProps = React.ComponentProps<typeof CheckboxPrimitive.Root> &
  React.ComponentProps<"button">;

function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root {...props} asChild>
      <Hitbox size="default" position="all" radius="sm">
        <button
          data-slot="checkbox"
          className={cn(
            "peer border-input dark:bg-input/30 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:border-primary focus-visible:border-ring focus-visible:ring-ring/80 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive grid size-4 shrink-0 place-content-center rounded-[4px] border shadow-xs transition-colors duration-200 outline-none focus-visible:ring-[1px] disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <CheckboxPrimitive.Indicator asChild>
            <svg
              data-slot="checkbox-indicator"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="3.5"
              stroke="currentColor"
              className="group size-3.5 text-inherit"
            >
              <path
                className="group-data-[state=indeterminate]:hidden"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 12.75l6 6 9-13.5"
              />
              <path
                className="hidden group-data-[state=indeterminate]:block"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5.25 12h13.5"
              />
            </svg>
          </CheckboxPrimitive.Indicator>
        </button>
      </Hitbox>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
