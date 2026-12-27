"use client";

import { useMemo } from "react";
import Link from "next/link";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@hvelv/ui/components/breadcrumb";
import {
  BarChart3,
  Home,
  Link2,
  Settings,
  Shield,
  UserPlus,
  Users,
} from "@hvelv/ui/components/icons";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";

import { useShell } from "@/features/datarooms";
import { AddMemberTab } from "@/features/datarooms/components/room/groups-detail/AddMemberTab";
import { AnalyticsTab } from "@/features/datarooms/components/room/groups-detail/AnalyticsTab";
import { ArchivedGroupBanner } from "@/features/datarooms/components/room/groups-detail/ArchivedGroupBanner";
import { GeneralTab } from "@/features/datarooms/components/room/groups-detail/GeneralTab";
import { GroupLinksTab } from "@/features/datarooms/components/room/groups-detail/GroupLinksTab";
import { PermissionsTab } from "@/features/datarooms/components/room/groups-detail/PermissionsTab";
import { ViewersTabWrapper } from "@/features/datarooms/components/room/groups-detail/ViewersTabWrapper";
import { useOrg } from "@/features/organization";
import { useGroup } from "@/features/sharing";
import { groupsListUrl, roomGroupUrl } from "@/lib/utils";

const GROUP_TABS = new Set([
  "general",
  "members",
  "links",
  "permissions",
  "analytics",
  "viewer",
]);

export function GroupDetailClient() {
  const { t } = useLingui();
  const params = useParams();
  const searchParams = useSearchParams();
  const organizationSlug = String(params["slug"]);
  const rawDataroomId = Array.isArray(params["id"])
    ? params["id"][0]
    : params["id"];
  const rawGroupId = Array.isArray(params["groupId"])
    ? params["groupId"][0]
    : params["groupId"];
  if (!rawDataroomId || !rawGroupId) notFound();
  const dataroomId = rawDataroomId;
  const groupId = rawGroupId;
  const requestedTab = searchParams.get("tab") || "members";
  const activeTab = GROUP_TABS.has(requestedTab) ? requestedTab : "members";

  const { dataroom } = useShell();
  const { can, organizationId: shellOrganizationId } = useOrg();
  const canManageGroups = can("admin");
  const organizationId = dataroom?.organizationId ?? shellOrganizationId;

  const { group, isPending: groupIsPending } = useGroup({
    organizationSlug,
    organizationId,
    groupId,
    enabled: Boolean(organizationId),
  });

  const navigationItems = useMemo(
    () => [
      {
        label: t`Add Members`,
        value: "members",
        icon: <UserPlus className="h-4 w-4" />,
      },
      {
        label: t`Permissions`,
        value: "permissions",
        icon: <Shield className="h-4 w-4" />,
      },
      {
        label: t`Group Links`,
        value: "links",
        icon: <Link2 className="h-4 w-4" />,
      },
      {
        label: t`Analytics`,
        value: "analytics",
        icon: <BarChart3 className="h-4 w-4" />,
      },
      {
        label: t`Viewers`,
        value: "viewer",
        icon: <Users className="h-4 w-4" />,
      },
      {
        label: t`General`,
        value: "general",
        icon: <Settings className="h-4 w-4" />,
      },
    ],
    [t],
  );

  const tabHeader = useMemo(() => {
    const tabMap: Record<string, { title: string; subtitle: string }> = {
      general: {
        title: t`General Settings`,
        subtitle: t`Manage group settings, access controls, and preferences`,
      },
      members: {
        title: t`Add Members`,
        subtitle: t`Add viewers to this group`,
      },
      links: {
        title: t`Group Links`,
        subtitle: t`Manage links associated with this group`,
      },
      permissions: {
        title: t`Permissions`,
        subtitle: t`Set view, download, and manage permissions for documents and folders`,
      },
      analytics: {
        title: t`Analytics`,
        subtitle: t`View group activity and engagement metrics`,
      },
      viewer: {
        title: t`Viewers`,
        subtitle: t`View all viewers who accessed this group's links`,
      },
    };
    return tabMap[activeTab] ?? { title: "", subtitle: "" };
  }, [activeTab, t]);

  const ready = Boolean(organizationId && group && !groupIsPending);
  const groupName = group?.name ?? "";
  const groupDescription = group?.description || undefined;
  const readOnly =
    (dataroom?.isArchived ?? false) || Boolean(group?.archivedAt);
  const tabReadOnly = readOnly || !canManageGroups;
  const { title, subtitle } = tabHeader;

  const basePath = roomGroupUrl(organizationSlug, dataroomId, groupId);
  const groupsListPath = group?.archivedAt
    ? `${groupsListUrl(organizationSlug, dataroomId)}?archived=true`
    : groupsListUrl(organizationSlug, dataroomId);

  return (
    <div className="flex h-full w-full">
      <Sidebar collapsible="none" className="w-64 shrink-0 self-start border-r">
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              {navigationItems.map((item) => {
                const isActive = activeTab === item.value;
                return (
                  <SidebarMenuItem key={item.value}>
                    <SidebarMenuButton asChild isActive={isActive}>
                      <Link href={`${basePath}?tab=${item.value}`}>
                        {item.icon}
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="bg-background shrink-0 border-b p-6">
          <Breadcrumb aria-label={t`Breadcrumb`}>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link
                    href={groupsListPath}
                    className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors"
                  >
                    <Home className="h-4 w-4" />
                    <span>{t`Groups`}</span>
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{groupName}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          {groupDescription && (
            <p className="text-muted-foreground mt-2 text-sm">
              {groupDescription}
            </p>
          )}
          <h2 className="text-foreground mt-4 text-lg font-medium">{title}</h2>
          {subtitle && (
            <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>
          )}
        </div>

        <div className="flex-1 p-6">
          {!groupIsPending && (!group || group.dataRoomId !== dataroomId)
            ? notFound()
            : null}
          {ready && group?.archivedAt ? (
            <ArchivedGroupBanner
              groupId={groupId}
              groupName={group.name}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId ?? ""}
              canManage={canManageGroups && !dataroom?.isArchived}
            />
          ) : null}

          {activeTab === "general" && (
            <GeneralTab
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId ?? ""}
              readOnly={tabReadOnly}
            />
          )}

          {activeTab === "members" && (
            <AddMemberTab
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId ?? ""}
              readOnly={tabReadOnly}
            />
          )}

          {activeTab === "links" && (
            <GroupLinksTab
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId ?? ""}
              readOnly={tabReadOnly}
            />
          )}

          {activeTab === "permissions" && (
            <PermissionsTab
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
              organizationId={organizationId ?? ""}
              readOnly={tabReadOnly}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsTab
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
            />
          )}
          {activeTab === "viewer" && (
            <ViewersTabWrapper
              groupId={groupId}
              dataRoomId={dataroomId}
              organizationSlug={organizationSlug}
            />
          )}
        </div>
      </div>
    </div>
  );
}
