"use client";

import * as React from "react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarRail,
  SidebarHeader as UISidebarHeader,
} from "@hvelv/ui/components/sidebar";

import { HoverProvider } from "@/hooks/layout/useSidebarHover";
import { roomsUrl } from "@/lib/utils/routes/dataroomRoutes";

import { SidebarFooterBar } from "../SidebarFooterBar";
import { SidebarHeader } from "../SidebarHeader";
import { TrialUpgradeFooter } from "../TrialUpgradeFooter";
import { OrgMainSidebarNav } from "./OrgMainSidebarNav";
import { SettingsSidebarNav } from "./SettingsSidebarNav";
import { useOrgSidebar } from "./useOrgSidebar";
import { WorkspaceSidebarNav } from "./WorkspaceSidebarNav";

export function OrgSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const {
    pathname,
    isCollapsed,
    isDataroomRoute,
    isSettingsRoute,
    orgForNav,
    accountTabs,
    pinnedDataroomNavItems,
    showDataroomSidebar,
    dataroomNavigationItems,
    roomSettingsTab,
    roomSettingsExpanded,
    setRoomSettingsExpanded,
    activeDataroom,
    pinnedGroupNavItems,
    expandedSections,
    toggleSection,
    pinnedGroupsExpanded,
    setPinnedGroupsExpanded,
    organizationSlug,
    dataroomId,
    hover,
  } = useOrgSidebar();

  return (
    <HoverProvider value={hover.ctx}>
      <Sidebar
        collapsible="icon"
        onMouseEnter={hover.onEnter}
        onMouseLeave={hover.onLeave}
        {...props}
      >
        <UISidebarHeader>
          <SidebarHeader />
        </UISidebarHeader>
        <SidebarContent className="overflow-x-hidden">
          {showDataroomSidebar && organizationSlug && dataroomId ? (
            <div key="dataroom-sidebar-nav">
              <WorkspaceSidebarNav
                dataroomName={activeDataroom?.name}
                navigationItems={dataroomNavigationItems}
                backHref={roomsUrl(orgForNav)}
                pathname={pathname}
                isCollapsed={isCollapsed}
                pinnedGroupItems={pinnedGroupNavItems}
                pinnedGroupsExpanded={pinnedGroupsExpanded}
                onTogglePinnedGroups={() =>
                  setPinnedGroupsExpanded((prev) => !prev)
                }
                organizationSlug={organizationSlug}
                dataroomId={dataroomId}
                settingsTab={roomSettingsTab}
                roomSettingsExpanded={roomSettingsExpanded}
                onToggleRoomSettings={() =>
                  setRoomSettingsExpanded((prev) => !prev)
                }
              />
            </div>
          ) : isSettingsRoute ? (
            <div key="settings-sidebar-nav">
              <SettingsSidebarNav pathname={pathname} orgForNav={orgForNav} />
            </div>
          ) : (
            <div key="org-sidebar-nav">
              <OrgMainSidebarNav
                pathname={pathname}
                isCollapsed={isCollapsed}
                isDataroomRoute={isDataroomRoute}
                orgForNav={orgForNav}
                pinnedItems={pinnedDataroomNavItems}
                accountTabs={accountTabs}
                expandedSections={expandedSections}
                onToggleSection={toggleSection}
              />
            </div>
          )}
        </SidebarContent>
        <SidebarFooter>
          <TrialUpgradeFooter
            organizationSlug={organizationSlug}
            isCollapsed={isCollapsed}
          />
          <SidebarFooterBar isCollapsed={isCollapsed} />
        </SidebarFooter>
        {!hover.enabled && <SidebarRail />}
      </Sidebar>
    </HoverProvider>
  );
}
