import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

interface DropdownButtonProps extends React.ComponentProps<"button"> {
  readonly children: React.ReactNode;
  readonly className?: string | undefined;
}

export function DropdownButton({
  className,
  children,
  ref,
  ...props
}: DropdownButtonProps) {
  return (
    <button
      ref={ref}
      className={cn(
        "group text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-accent-foreground data-[state=open]:ring-ring data-[state=open]:hover:bg-accent relative inline-flex h-8 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent px-2 text-center text-xs font-normal shadow-none transition-all duration-200 ease-out outline-none focus-visible:ring-2 focus-visible:ring-offset-1 [&_svg]:h-5 [&_svg]:w-5 [&_svg]:text-current",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

DropdownButton.displayName = "DropdownButton";
