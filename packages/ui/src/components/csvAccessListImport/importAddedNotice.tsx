"use client";

import { CheckCircle2 } from "@hvelv/ui/components/icons";

import { cn } from "../../lib/utils";
import type { CsvAccessListCopy } from "./types";

interface ImportAddedNoticeProps {
  readonly copy: CsvAccessListCopy;
  readonly className?: string | undefined;
  readonly addedCount: number;
}

export function CsvImportAddedNotice({
  copy,
  className,
  addedCount,
}: ImportAddedNoticeProps) {
  return (
    <div
      className={cn("flex items-center gap-2 text-xs", className)}
      role="status"
      aria-live="polite"
    >
      <CheckCircle2 className="size-4 text-green-600" />
      <span className="text-foreground">{copy.added(addedCount)}</span>
    </div>
  );
}
