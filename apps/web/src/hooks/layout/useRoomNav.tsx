"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  BarChart3,
  CircleQuestionMark,
  Cog,
  FileText,
  Folder,
  Link2,
  ListTodo,
  Users,
} from "@hvelv/ui/components/icons";

import type { NavEntry } from "@/components/layouts";
import {
  groupsListUrl,
  isDownloadsPathname,
  linksPermissionsUrl,
  parseRoomSettingsTab,
  resolveGroupId,
  roomPageUrl,
  type RoomSettingsTab,
} from "@/lib/utils/routes/dataroomRoutes";

import { useSearchQueryString } from "./useRouteConfig";

const INACTIVE_PAGE_FLAGS = {
  isContentPage: false,
  isDownloadsPage: false,
  isGroupsListPage: false,
  isLinksPage: false,
  isAnalyticsPage: false,
  isAuditLogPage: false,
  isTasksPage: false,
  isQAPage: false,
  isSettingsPage: false,
  isGroupsSectionActive: false,
} as const;

export const ROOM_NAV_IDS = {
  content: "content",
  links: "links",
  groups: "groups",
  analytics: "analytics",
  auditLog: "audit-log",
  tasks: "tasks",
  qa: "qa",
  settings: "settings",
} as const;

export function useRoomNav({
  organizationSlug,
  dataroomId,
  enabled = true,
}: {
  organizationSlug: string;
  dataroomId: string;
  enabled?: boolean | undefined;
}) {
  const { t } = useLingui();
  const pathname = usePathname();
  const search = useSearchQueryString();

  const isActive = enabled && Boolean(organizationSlug && dataroomId);

  const groupId = useMemo(
    () =>
      isActive
        ? resolveGroupId(pathname, new URLSearchParams(search).get("groupId"))
        : undefined,
    [isActive, pathname, search],
  );

  const pageState = useMemo(() => {
    if (!isActive) {
      return {
        ...INACTIVE_PAGE_FLAGS,
      };
    }

    const groupsListPath = groupsListUrl(organizationSlug, dataroomId);
    const isGroupsListPage = pathname === groupsListPath;
    const dataroomBasePath = `/organization/${organizationSlug}/datarooms/${dataroomId}`;

    const isDeletedContentRoot =
      pathname === `${dataroomBasePath}/deleted` ||
      pathname === `${dataroomBasePath}/deleted/`;
    const isFolderContentPage =
      pathname.startsWith(`${dataroomBasePath}/folders/`) ||
      pathname.startsWith(`${dataroomBasePath}/deleted/folders/`);
    const isContentPage =
      pathname === dataroomBasePath ||
      pathname === `${dataroomBasePath}/` ||
      isDeletedContentRoot ||
      isFolderContentPage;
    const isDownloadsPage = isDownloadsPathname(pathname);
    const isAnalyticsPage =
      pathname === `${dataroomBasePath}/analytics` ||
      pathname.startsWith(`${dataroomBasePath}/analytics/`);
    const isAuditLogPage =
      pathname === `${dataroomBasePath}/audit-log` ||
      pathname.startsWith(`${dataroomBasePath}/audit-log/`);
    const isTasksPage =
      pathname === `${dataroomBasePath}/tasks` ||
      pathname.startsWith(`${dataroomBasePath}/tasks/`);
    const isQAPage =
      pathname === `${dataroomBasePath}/qa` ||
      pathname.startsWith(`${dataroomBasePath}/qa/`);
    const isSettingsPage =
      pathname === `${dataroomBasePath}/settings` ||
      pathname.startsWith(`${dataroomBasePath}/settings/`);
    const isLinksPage =
      pathname === `${dataroomBasePath}/links-permissions` ||
      pathname.startsWith(`${dataroomBasePath}/links-permissions/`);
    const isGroupsSectionActive =
      isGroupsListPage || pathname.startsWith(`${groupsListPath}/`);

    return {
      isContentPage,
      isDownloadsPage,
      isGroupsListPage,
      isLinksPage,
      isAnalyticsPage,
      isAuditLogPage,
      isTasksPage,
      isQAPage,
      isSettingsPage,
      isGroupsSectionActive,
    };
  }, [dataroomId, isActive, organizationSlug, pathname]);

  const settingsTab: RoomSettingsTab = useMemo(() => {
    if (!pageState.isSettingsPage) return "general";
    return parseRoomSettingsTab(new URLSearchParams(search).get("tab"));
  }, [pageState.isSettingsPage, search]);

  const navigationItems: NavEntry[] = useMemo(() => {
    if (!isActive) return [];

    const {
      isContentPage,
      isLinksPage,
      isGroupsSectionActive,
      isAnalyticsPage,
      isAuditLogPage,
      isTasksPage,
      isQAPage,
      isSettingsPage,
    } = pageState;

    return [
      {
        id: ROOM_NAV_IDS.content,
        label: t`Content`,
        href: roomPageUrl(organizationSlug, dataroomId, "content"),
        icon: <Folder className="h-4 w-4" />,
        active: isContentPage,
      },
      {
        id: ROOM_NAV_IDS.links,
        label: t`Links & Permissions`,
        href: linksPermissionsUrl(organizationSlug, dataroomId),
        icon: <Link2 className="h-4 w-4" />,
        active: isLinksPage,
      },
      {
        id: ROOM_NAV_IDS.groups,
        label: t`Groups`,
        href: groupsListUrl(organizationSlug, dataroomId),
        icon: <Users className="h-4 w-4" />,
        active: isGroupsSectionActive,
      },
      {
        id: ROOM_NAV_IDS.analytics,
        label: t`Analytics`,
        href: roomPageUrl(organizationSlug, dataroomId, "analytics"),
        icon: <BarChart3 className="h-4 w-4" />,
        active: isAnalyticsPage,
      },
      {
        id: ROOM_NAV_IDS.auditLog,
        label: t`Audit Log`,
        href: groupId
          ? `${roomPageUrl(organizationSlug, dataroomId, "audit-log")}?groupId=${encodeURIComponent(groupId)}`
          : roomPageUrl(organizationSlug, dataroomId, "audit-log"),
        icon: <FileText className="h-4 w-4" />,
        active: isAuditLogPage,
      },
      {
        id: ROOM_NAV_IDS.tasks,
        label: t`Tasks`,
        href: roomPageUrl(organizationSlug, dataroomId, "tasks"),
        icon: <ListTodo className="h-4 w-4" />,
        active: isTasksPage,
      },
      {
        id: ROOM_NAV_IDS.qa,
        label: t`Q&A`,
        href: roomPageUrl(organizationSlug, dataroomId, "qa"),
        icon: <CircleQuestionMark className="h-4 w-4" />,
        active: isQAPage,
      },
      {
        id: ROOM_NAV_IDS.settings,
        label: t`Settings`,
        href: roomPageUrl(organizationSlug, dataroomId, "settings"),
        icon: <Cog className="h-4 w-4" />,
        active: isSettingsPage,
      },
    ];
  }, [dataroomId, groupId, isActive, organizationSlug, pageState, t]);

  return {
    navigationItems,
    settingsTab,
    ...pageState,
  };
}
