"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { Cog, Sliders, Users } from "@hvelv/ui/components/icons";
import {
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";

import {
  roomPageUrl,
  roomSettingsUrl,
  type RoomSettingsTab,
} from "@/lib/utils/routes/dataroomRoutes";

import {
  CollapsibleChevron,
  CollapsibleSectionContent,
  SidebarLinkMenuItem,
} from "../SidebarParts";

interface RoomSettingsNavProps {
  isCollapsed: boolean;
  organizationSlug: string;
  dataroomId: string;
  settingsTab: RoomSettingsTab;
  isActive: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}

export function RoomSettingsNav({
  isCollapsed,
  organizationSlug,
  dataroomId,
  settingsTab,
  isActive,
  isExpanded,
  onToggle,
}: RoomSettingsNavProps) {
  const { t } = useLingui();
  const basePath = roomPageUrl(organizationSlug, dataroomId, "settings");

  return (
    <div>
      <SidebarMenuItem>
        {isCollapsed ? (
          <SidebarMenuButton asChild isActive={isActive} tooltip={t`Settings`}>
            <Link href={basePath}>
              <Cog className="h-4 w-4" />
              <span className="sidebar-text">{t`Settings`}</span>
            </Link>
          </SidebarMenuButton>
        ) : (
          <div className="w-full">
            <SidebarGroupLabel
              className="hover:bg-sidebar-accent/50 flex cursor-pointer items-center justify-between rounded-md px-2 py-1"
              onClick={onToggle}
            >
              <div className="flex items-center gap-2">
                <Cog className="h-4 w-4" />
                <span className="sidebar-text">{t`Settings`}</span>
              </div>
              <CollapsibleChevron isExpanded={isExpanded} />
            </SidebarGroupLabel>

            <CollapsibleSectionContent
              isExpanded={isExpanded}
              contentKey="room-settings-content"
            >
              <SidebarMenu className="ml-4">
                <SidebarLinkMenuItem
                  icon={Sliders}
                  label={t`General`}
                  href={roomSettingsUrl(
                    organizationSlug,
                    dataroomId,
                    "general",
                  )}
                  isActive={isActive && settingsTab === "general"}
                  tooltip={t`General`}
                />
                <SidebarLinkMenuItem
                  icon={Users}
                  label={t`Members`}
                  href={roomSettingsUrl(
                    organizationSlug,
                    dataroomId,
                    "members",
                  )}
                  isActive={isActive && settingsTab === "members"}
                  tooltip={t`Members`}
                />
              </SidebarMenu>
            </CollapsibleSectionContent>
          </div>
        )}
      </SidebarMenuItem>
    </div>
  );
}
