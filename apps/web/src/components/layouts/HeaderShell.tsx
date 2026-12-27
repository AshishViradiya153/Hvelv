"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

const HEADER_OUTER_CLASSES =
  "border-border/40 bg-background w-full shrink-0 border-b";

const HEADER_INNER_CLASSES =
  "mx-auto flex h-12 w-full items-center justify-between px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12";

interface HeaderShellProps extends React.HTMLAttributes<HTMLElement> {
  containerClassName?: string | undefined;
  children: React.ReactNode;
  as?: "header" | "nav" | undefined;
}

export function HeaderShell({
  className,
  containerClassName,
  children,
  as: Component = "header",
  ...props
}: HeaderShellProps) {
  return (
    <Component className={cn(HEADER_OUTER_CLASSES, className)} {...props}>
      <div className={cn(HEADER_INNER_CLASSES, containerClassName)}>
        {children}
      </div>
    </Component>
  );
}
