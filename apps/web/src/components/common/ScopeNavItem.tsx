"use client";

import type { MouseEventHandler, ReactNode } from "react";
import Link from "next/link";

import type { LucideIcon } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

export function ScopeNavItem({
  href,
  label,
  icon: Icon,
  active,
  collapsed,
  badge,
  trailing,
  onClick,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  collapsed?: boolean | undefined;
  badge?: number | undefined;
  trailing?: ReactNode | undefined;
  onClick?: MouseEventHandler<HTMLAnchorElement> | undefined;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          {...(onClick !== undefined ? { onClick } : {})}
          {...(active ? { "aria-current": "page" as const } : {})}
          className={cn(
            "group relative flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            active &&
              "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
            collapsed && "justify-center p-2",
          )}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {collapsed ? null : (
            <>
              <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
              {badge && badge > 0 ? (
                <span className="bg-primary text-primary-foreground rounded-full px-1.5 text-xs font-semibold">
                  {badge}
                </span>
              ) : null}
              {trailing}
            </>
          )}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
