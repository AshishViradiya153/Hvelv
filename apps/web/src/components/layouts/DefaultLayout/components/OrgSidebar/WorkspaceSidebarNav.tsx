"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { ArrowLeft, Users } from "@hvelv/ui/components/icons";
import { OrganizationIcon } from "@hvelv/ui/components/icons/OrganizationIcon";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { SidebarGroup, SidebarMenu } from "@hvelv/ui/components/sidebar";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

import type { NavEntry } from "@/components/layouts";
import { ROOM_NAV_IDS } from "@/hooks/layout/useRoomNav";
import type { RoomSettingsTab } from "@/lib/utils/routes/dataroomRoutes";

import {
  PinnedItemsSidebarNav,
  type PinnedNavLink,
} from "../PinnedItemsSidebarNav";
import { SidebarLinkMenuItem } from "../SidebarParts";
import { RoomSettingsNav } from "./RoomSettingsNav";

interface WorkspaceSidebarNavProps {
  dataroomName?: string | null | undefined;
  navigationItems: NavEntry[];
  backHref: string;
  pathname: string;
  isCollapsed: boolean;
  pinnedGroupItems?: PinnedNavLink[] | undefined;
  pinnedGroupsExpanded?: boolean | undefined;
  onTogglePinnedGroups?: (() => void) | undefined;
  organizationSlug: string;
  dataroomId: string;
  settingsTab: RoomSettingsTab;
  roomSettingsExpanded: boolean;
  onToggleRoomSettings: () => void;
}

export function WorkspaceSidebarNav({
  dataroomName,
  navigationItems,
  backHref,
  pathname,
  isCollapsed,
  pinnedGroupItems,
  pinnedGroupsExpanded,
  onTogglePinnedGroups,
  organizationSlug,
  dataroomId,
  settingsTab,
  roomSettingsExpanded,
  onToggleRoomSettings,
}: WorkspaceSidebarNavProps) {
  const { t } = useLingui();
  const router = useRouter();

  const goBack = useCallback(() => {
    router.push(backHref);
  }, [router, backHref]);

  useKeyboardShortcut("r", goBack, { priority: 1 });

  return (
    <div className="space-y-2">
      <SidebarGroup className="gap-0.5">
        <SidebarMenu>
          <Link
            href={backHref}
            prefetch={false}
            title={t`Back to data rooms`}
            aria-label={t`Back to data rooms`}
            className={cn(
              "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/60",
              "inline-flex h-7 w-fit max-w-full items-center gap-1 rounded-md px-2 py-0.5",
              "text-xs font-medium transition-colors",
              "group-data-[collapsible=icon]:size-7 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0",
            )}
          >
            <ArrowLeft className="size-3 shrink-0" />
            <span className="sidebar-text truncate">{t`Back`}</span>
            <KbdGroup className="hidden group-data-[collapsible=icon]:hidden md:inline-flex">
              <Kbd>R</Kbd>
            </KbdGroup>
          </Link>
          {dataroomName ? (
            <div className="px-2 py-1.5 group-data-[collapsible=icon]:hidden">
              <p className="text-foreground sidebar-text truncate text-xs font-medium">
                {dataroomName}
              </p>
            </div>
          ) : null}
          {navigationItems.map((item) =>
            item.id === ROOM_NAV_IDS.settings ? (
              <RoomSettingsNav
                key="room-settings-nav"
                isCollapsed={isCollapsed}
                organizationSlug={organizationSlug}
                dataroomId={dataroomId}
                settingsTab={settingsTab}
                isActive={item.active ?? false}
                isExpanded={roomSettingsExpanded}
                onToggle={onToggleRoomSettings}
              />
            ) : item.id === ROOM_NAV_IDS.groups ? (
              <PinnedItemsSidebarNav
                key="groups-nav"
                isCollapsed={isCollapsed}
                pathname={pathname}
                isExpanded={pinnedGroupsExpanded ?? false}
                onToggleExpanded={onTogglePinnedGroups ?? (() => {})}
                pinnedItems={pinnedGroupItems ?? []}
                label={t`Groups`}
                icon={item.icon ?? <Users className="h-4 w-4 shrink-0" />}
                allIcon={OrganizationIcon}
                allHref={item.href ?? ""}
                contentKey="groups-content"
                isActive={item.active ?? false}
                collapsedLabel={t`Groups`}
                renderEmpty={() =>
                  item.href ? (
                    <SidebarLinkMenuItem
                      leading={item.icon}
                      label={t`Groups`}
                      href={item.href}
                      isActive={item.active ?? false}
                      tooltip={t`Groups`}
                    />
                  ) : null
                }
              />
            ) : item.href ? (
              <SidebarLinkMenuItem
                key={item.id ?? item.label}
                leading={item.icon}
                label={item.label}
                href={item.href}
                isActive={item.active ?? false}
                tooltip={item.label}
              />
            ) : null,
          )}
        </SidebarMenu>
      </SidebarGroup>
    </div>
  );
}
