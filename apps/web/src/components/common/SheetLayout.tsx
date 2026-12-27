"use client";

import type { ReactNode } from "react";

import { cn } from "@hvelv/ui/lib/utils";

const SHEET_BODY_CLASSNAME =
  "grid min-h-0 flex-1 auto-rows-min space-y-2 overflow-y-auto px-4 pb-4";

export function SheetBody({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <div className={cn(SHEET_BODY_CLASSNAME, className)}>{children}</div>;
}

export function SheetFooterSplit({
  start,
  end,
}: {
  start?: ReactNode | undefined;
  end?: ReactNode | undefined;
}) {
  return (
    <div className="flex w-full items-center justify-between">
      <div className="flex gap-2">{start}</div>
      <div className="flex gap-2">{end}</div>
    </div>
  );
}
