"use client";

import Image from "next/image";
import Link from "next/link";

import { Logo } from "@hvelv/ui/components/logo";
import { useSidebar } from "@hvelv/ui/components/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { Bell } from "@/features/notifications/components/Bell";

import { OrgSelector } from "./OrgSelector";

function CollapsedSidebarBrand() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href="/organizations"
          className="flex size-8 items-center justify-center"
          aria-label="Hvelv"
        >
          <Image
            src="/brand-64x64.png"
            alt=""
            aria-hidden
            width={24}
            height={24}
            className="object-contain dark:invert"
          />
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" align="center">
        Hvelv
      </TooltipContent>
    </Tooltip>
  );
}

export function SidebarHeader() {
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <div>
      <div
        className={cn(
          "bg-sidebar-accent/50 flex w-full items-center rounded-md transition-colors",
          isCollapsed ? "flex-col justify-center gap-1 py-1" : "px-2 py-2",
        )}
      >
        {isCollapsed ? (
          <CollapsedSidebarBrand />
        ) : (
          <div className="flex w-full min-w-0 items-center justify-between gap-2">
            <Logo href="/organizations" />
            <div className="flex shrink-0 items-center gap-1">
              <Bell />
              <OrgSelector showOrgSummary={false} showMenu />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
