"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Bell,
  CircleUserRound,
  Cog,
  FileText,
  Inbox,
  LockerIcon,
} from "@hvelv/ui/components/icons";
import { OrganizationIcon } from "@hvelv/ui/components/icons/OrganizationIcon";

import { roomsUrl } from "@/lib/utils/routes/dataroomRoutes";
import { settingsUrl } from "@/lib/utils/routes/settingsRoutes";

import {
  PinnedItemsSidebarNav,
  type PinnedNavLink,
} from "../PinnedItemsSidebarNav";
import { SidebarLinkMenuItem, SidebarNavGroup } from "../SidebarParts";
import { OrgAccountNav } from "./OrgAccountNav";
import type { AccountTabWithLabel, ExpandedSections, OrgNavOrg } from "./types";

interface OrgMainSidebarNavProps {
  pathname: string;
  isCollapsed: boolean;
  isDataroomRoute: boolean;
  orgForNav: OrgNavOrg;
  pinnedItems: PinnedNavLink[];
  accountTabs: AccountTabWithLabel[];
  expandedSections: ExpandedSections;
  onToggleSection: (section: keyof ExpandedSections) => void;
}

export function OrgMainSidebarNav({
  pathname,
  isCollapsed,
  isDataroomRoute,
  orgForNav,
  pinnedItems,
  accountTabs,
  expandedSections,
  onToggleSection,
}: OrgMainSidebarNavProps) {
  const { t } = useLingui();

  return (
    <div key="sidebar-content" className="space-y-2">
      <div>
        <SidebarNavGroup>
          <SidebarLinkMenuItem
            icon={FileText}
            label={t`All Documents`}
            href={
              orgForNav ? `/organization/${orgForNav.slug}` : "/organizations"
            }
            isActive={
              pathname.startsWith("/organization/") &&
              !pathname.includes("/dashboard") &&
              !pathname.includes("/datarooms") &&
              !pathname.includes("/file-requests") &&
              !pathname.includes("/agreements") &&
              !pathname.includes("/contacts") &&
              !pathname.includes("/notifications") &&
              !pathname.includes("/viewer") &&
              !pathname.includes("/settings") &&
              !pathname.includes("/account")
            }
            tooltip={t`All Documents`}
          />
          <PinnedItemsSidebarNav
            isCollapsed={isCollapsed}
            pathname={pathname}
            isExpanded={expandedSections.datarooms}
            onToggleExpanded={() => onToggleSection("datarooms")}
            pinnedItems={pinnedItems}
            label={t`Data Rooms`}
            icon={<LockerIcon className="h-4 w-4 shrink-0" />}
            allIcon={OrganizationIcon}
            allHref={roomsUrl(orgForNav)}
            contentKey="datarooms-content"
            isActive={isDataroomRoute}
            collapsedLabel={t`Data Rooms`}
            renderEmpty={() => (
              <SidebarLinkMenuItem
                icon={LockerIcon}
                label={t`Data Rooms`}
                href={roomsUrl(orgForNav)}
                isActive={isDataroomRoute}
                tooltip={t`Data Rooms`}
              />
            )}
          />
          <SidebarLinkMenuItem
            icon={Inbox}
            label={t`Collect documents`}
            href={
              orgForNav
                ? `/organization/${orgForNav.slug}/file-requests`
                : "/organizations"
            }
            isActive={pathname.includes("/file-requests")}
            tooltip={t`Collect documents`}
          />
          <SidebarLinkMenuItem
            icon={FileText}
            label={t`Agreements`}
            href={
              orgForNav
                ? `/organization/${orgForNav.slug}/agreements`
                : "/organizations"
            }
            isActive={pathname.includes("/agreements")}
            tooltip={t`Agreements`}
          />
          <SidebarLinkMenuItem
            icon={CircleUserRound}
            label={t`Contacts / Viewer`}
            href={
              orgForNav
                ? `/organization/${orgForNav.slug}/contacts`
                : "/organizations"
            }
            isActive={pathname.includes("/contacts")}
            tooltip={t`Contacts / Viewers`}
          />
          <SidebarLinkMenuItem
            icon={Bell}
            label={t`Notifications`}
            href={
              orgForNav
                ? `/organization/${orgForNav.slug}/notifications`
                : "/organizations"
            }
            isActive={pathname.includes("/notifications")}
            tooltip={t`Notifications`}
          />
          <SidebarLinkMenuItem
            icon={Cog}
            label={t`Settings`}
            href={settingsUrl(orgForNav)}
            isActive={
              pathname.includes("/settings") && !pathname.includes("/datarooms")
            }
            tooltip={t`Settings`}
          />
          <OrgAccountNav
            isCollapsed={isCollapsed}
            accountTabs={accountTabs}
            pathname={pathname}
            isExpanded={expandedSections.account}
            onToggle={() => onToggleSection("account")}
          />
        </SidebarNavGroup>
      </div>
    </div>
  );
}
