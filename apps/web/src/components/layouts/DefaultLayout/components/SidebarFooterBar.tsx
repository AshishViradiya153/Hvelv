"use client";

import { useLingui } from "@lingui/react/macro";

import { DropdownButton } from "@hvelv/ui/components/dropdownButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronsUpDown } from "@hvelv/ui/components/icons";
import { useSidebar } from "@hvelv/ui/components/sidebar";

import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { useHoverCtx } from "@/hooks/layout/useSidebarHover";

import { OrgSelector } from "./OrgSelector";
import { UserMenuContent } from "./UserMenuContent";
import { UserPreferencesMenuItems } from "./UserPreferencesMenuItems";

interface SidebarFooterBarProps {
  isCollapsed?: boolean | undefined;
}

export function SidebarFooterBar({
  isCollapsed = false,
}: SidebarFooterBarProps) {
  const { t } = useLingui();
  const { user } = useSessionContext();
  const { isMobile } = useSidebar();
  const hover = useHoverCtx();

  return (
    <div
      className={`bg-sidebar-accent/50 group flex w-full items-center rounded-md transition-colors ${
        isCollapsed ? "justify-center" : "px-2 py-2"
      }`}
    >
      <div className="flex w-full min-w-0 items-center justify-between gap-2">
        <OrgSelector
          className="flex min-w-0 flex-1 items-center"
          isCollapsed={isCollapsed}
          showOrgSummary
          showMenu={false}
        />
        {!isCollapsed && user ? (
          <DropdownMenu
            onOpenChange={(open) => {
              if (!hover?.enabled) return;
              if (open) {
                hover.pin();
              } else {
                hover.unpin();
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <DropdownButton
                aria-label={t`User options`}
                aria-haspopup="dialog"
                className="shrink-0 px-1.5!"
              >
                <div className="text-muted-foreground [&_svg]:h-[14px] [&_svg]:w-[14px]">
                  <ChevronsUpDown className="h-[14px] w-[14px]" />
                </div>
              </DropdownButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-72"
              align="end"
              aria-label={t`User menu`}
              side={isMobile ? "bottom" : "top"}
              sideOffset={4}
            >
              <UserMenuContent
                user={user}
                preferences={<UserPreferencesMenuItems />}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
}
