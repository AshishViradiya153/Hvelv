"use client";

import type { ReactNode } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { ScaffoldDescription, ScaffoldTitle } from "../Scaffold";

interface PageHeaderProps {
  title?: string | ReactNode | undefined;
  subtitle?: string | ReactNode | undefined;
  icon?: ReactNode | undefined;
  primaryActions?: ReactNode | undefined;
  secondaryActions?: ReactNode | undefined;
  className?: string | undefined;
  isCompact?: boolean | undefined;
}

export const PageHeader = ({
  title,
  subtitle,
  icon,
  primaryActions,
  secondaryActions,
  className,
  isCompact = false,
}: PageHeaderProps) => {
  const hasActions = Boolean(primaryActions || secondaryActions);

  const actions = hasActions && (
    <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
      {secondaryActions && (
        <div className="flex flex-wrap items-center gap-2">
          {secondaryActions}
        </div>
      )}
      {primaryActions && (
        <div className="flex flex-wrap items-center gap-2">
          {primaryActions}
        </div>
      )}
    </div>
  );

  return (
    <div className={cn("space-y-4", className)}>
      {isCompact && (title || hasActions) && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          {title != null && (
            <div className="min-w-0 flex-1 basis-[min(100%,16rem)]">
              {title}
            </div>
          )}
          {actions}
        </div>
      )}

      {!isCompact && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-[min(100%,16rem)]">
            <div className="flex min-w-0 items-start gap-3">
              {icon && (
                <div className="text-muted-foreground shrink-0 pt-0.5">
                  {icon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {title && (
                  <ScaffoldTitle className="font-medium">{title}</ScaffoldTitle>
                )}
                {subtitle && (
                  <ScaffoldDescription className="text-muted-foreground sr-only text-sm">
                    {subtitle}
                  </ScaffoldDescription>
                )}
              </div>
            </div>
          </div>
          {actions}
        </div>
      )}
    </div>
  );
};
