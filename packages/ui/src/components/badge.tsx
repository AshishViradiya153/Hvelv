import * as React from "react";
import { type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";
import { badgeVariants } from "./badgeVariants";

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({
  className,
  variant = "default",
  size,
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {dot && (
        <svg
          className={badgeVariants({ dot })}
          fill="currentColor"
          viewBox="0 0 8 8"
        >
          <circle cx="4" cy="4" r="3" />
        </svg>
      )}
      {children}
    </div>
  );
}

export { Badge };
