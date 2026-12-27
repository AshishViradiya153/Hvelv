"use client";

import type { ReactNode } from "react";

import { cn } from "@hvelv/ui/lib/utils";

export function StepError({
  message,
  className,
}: {
  message: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "border-destructive bg-destructive/10 rounded-lg border p-4",
        className,
      )}
      role="alert"
    >
      <p className="text-destructive text-sm">{message}</p>
    </div>
  );
}
