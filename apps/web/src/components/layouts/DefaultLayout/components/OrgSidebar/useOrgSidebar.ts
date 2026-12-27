"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { useSidebar } from "@hvelv/ui/components/sidebar";

import { usePinnedGroups } from "@/features/datarooms/hooks/pins/usePinnedGroups";
import { usePinnedRooms } from "@/features/datarooms/hooks/pins/usePinnedRooms";
import useRoom from "@/features/datarooms/hooks/rooms/useRoom";
import useRooms from "@/features/datarooms/hooks/rooms/useRooms";
import useGroups from "@/features/sharing/hooks/access/useGroups";
import { useRoomNav } from "@/hooks/layout/useRoomNav";
import { useSidebarData } from "@/hooks/layout/useSidebarData";
import { useSidebarHover } from "@/hooks/layout/useSidebarHover";
import {
  accountNavTabs,
  accountPageLabels,
} from "@/lib/utils/routes/accountNav";
import {
  parseRoomIdFromPath,
  roomGroupUrl,
  roomUrl,
} from "@/lib/utils/routes/dataroomRoutes";

export function useOrgSidebar() {
  const { i18n } = useLingui();
  const pathname = usePathname();
  const { activeOrganization } = useSidebarData();
  const { state } = useSidebar();
  const isCollapsed = state === "collapsed";

  const isSettingsRoute = /^\/organization\/[^/]+\/settings(?:\/|$)/.test(
    pathname,
  );
  const isDataroomRoute = pathname.includes("/datarooms");
  const dataroomId = parseRoomIdFromPath(pathname);
  const pathnameOrganizationSlug = useMemo(() => {
    const match = pathname.match(/^\/organization\/([^/]+)/);
    const slug = match?.[1] ?? null;
    if (!slug || slug === "current") return null;
    return slug;
  }, [pathname]);
  const organizationSlug =
    pathnameOrganizationSlug ?? activeOrganization?.slug ?? undefined;
  const organizationId =
    activeOrganization?.id && activeOrganization.slug === organizationSlug
      ? activeOrganization.id
      : undefined;
  const orgForNav = useMemo(
    () => (organizationSlug ? { slug: organizationSlug } : null),
    [organizationSlug],
  );

  const accountTabs = useMemo(() => {
    const labels = accountPageLabels((descriptor) => i18n._(descriptor));
    return accountNavTabs().map((tab) => ({
      ...tab,
      label: labels[tab.page],
    }));
  }, [i18n]);

  const showDataroomSidebar = Boolean(dataroomId);

  const {
    navigationItems: dataroomNavigationItems,
    settingsTab: roomSettingsTab,
    isSettingsPage: isRoomSettingsPage,
  } = useRoomNav({
    organizationSlug: organizationSlug ?? "",
    dataroomId: dataroomId ?? "",
    enabled: showDataroomSidebar,
  });

  const { dataroom: activeDataroom } = useRoom({
    organizationSlug: organizationSlug ?? "",
    organizationId,
    dataroomId: dataroomId ?? "",
    enabled: showDataroomSidebar && Boolean(organizationSlug && dataroomId),
  });

  const { pinnedRooms, hasPinnedRooms } = usePinnedRooms(organizationSlug);
  const { datarooms, isPending: roomsPending } = useRooms({
    organizationSlug: organizationSlug ?? "",
    organizationId,
    enabled: pinnedRooms.length > 0 && Boolean(organizationSlug),
  });

  const pinnedDataroomNavItems = useMemo(() => {
    // Intersect with the live accessible list once loaded: a pin for a room
    // the user can no longer access must not render (name leak via storage).
    return pinnedRooms.flatMap((pinned) => {
      const live = datarooms.find((d) => d.id === pinned.id);
      if (!live && !roomsPending) return [];
      return [
        {
          id: pinned.id,
          name: live?.name ?? pinned.name,
          href: roomUrl(orgForNav, pinned.id),
        },
      ];
    });
  }, [orgForNav, datarooms, pinnedRooms, roomsPending]);

  const { pinnedGroups, hasPinnedGroups } = usePinnedGroups(
    organizationSlug,
    dataroomId ?? undefined,
  );
  const { groups, isPending: groupsPending } = useGroups({
    organizationSlug: organizationSlug ?? "",
    organizationId,
    dataRoomId: dataroomId ?? undefined,
    enabled:
      showDataroomSidebar &&
      pinnedGroups.length > 0 &&
      Boolean(organizationSlug && dataroomId),
  });

  const pinnedGroupNavItems = useMemo(() => {
    if (!organizationSlug || !dataroomId) return [];
    return pinnedGroups.flatMap((pinned) => {
      const live = groups.find((group) => group.id === pinned.id);
      if (!live && !groupsPending) return [];
      return [
        {
          id: pinned.id,
          name: live?.name ?? pinned.name,
          href: roomGroupUrl(organizationSlug, dataroomId, pinned.id),
        },
      ];
    });
  }, [dataroomId, groups, groupsPending, organizationSlug, pinnedGroups]);

  const [expandedSections, setExpandedSections] = useState({
    datarooms: true,
    account: true,
  });
  const [pinnedGroupsExpanded, setPinnedGroupsExpanded] = useState(true);
  const [roomSettingsExpanded, setRoomSettingsExpanded] = useState(true);

  const dataroomsAutoExpand = isDataroomRoute && hasPinnedRooms;
  const [prevDataroomsAutoExpand, setPrevDataroomsAutoExpand] =
    useState(dataroomsAutoExpand);
  if (dataroomsAutoExpand !== prevDataroomsAutoExpand) {
    setPrevDataroomsAutoExpand(dataroomsAutoExpand);
    if (dataroomsAutoExpand) {
      setExpandedSections((prev) =>
        prev.datarooms ? prev : { ...prev, datarooms: true },
      );
    }
  }

  const pinnedGroupsAutoExpand = showDataroomSidebar && hasPinnedGroups;
  const [pinnedAutoExpand, setPinnedAutoExpand] = useState(
    pinnedGroupsAutoExpand,
  );
  if (pinnedGroupsAutoExpand !== pinnedAutoExpand) {
    setPinnedAutoExpand(pinnedGroupsAutoExpand);
    if (pinnedGroupsAutoExpand) {
      setPinnedGroupsExpanded((prev) => (prev ? prev : true));
    }
  }

  const roomSettingsAutoExpand = showDataroomSidebar && isRoomSettingsPage;
  const [roomAutoExpand, setRoomAutoExpand] = useState(roomSettingsAutoExpand);
  if (roomSettingsAutoExpand !== roomAutoExpand) {
    setRoomAutoExpand(roomSettingsAutoExpand);
    if (roomSettingsAutoExpand) {
      setRoomSettingsExpanded((prev) => (prev ? prev : true));
    }
  }

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const { onEnter, onLeave, enabled, ctx } = useSidebarHover();

  return {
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
    hover: { onEnter, onLeave, enabled, ctx },
  };
}
