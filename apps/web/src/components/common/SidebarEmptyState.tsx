"use client";

import type { ReactNode } from "react";

import type { LucideIcon } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

interface SidebarEmptyStateProps {
  icon: LucideIcon;
  title: ReactNode;
  className?: string | undefined;
}

export function SidebarEmptyState({
  icon: Icon,
  title,
  className,
}: SidebarEmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center gap-2 px-4 py-8 text-center",
        className,
      )}
    >
      <span className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-md">
        <Icon className="size-4" aria-hidden />
      </span>
      <p className="text-sm font-medium">{title}</p>
    </div>
  );
}
