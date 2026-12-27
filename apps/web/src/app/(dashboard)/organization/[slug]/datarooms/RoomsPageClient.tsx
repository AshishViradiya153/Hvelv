"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import { CreateRoomButton, useRooms } from "@/features/datarooms";
import {
  organizationDashboardPath,
  useOrgIdentity,
} from "@/features/organization";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { withTabHref } from "@/lib/utils/routes/tabHref";

const RoomsList = dynamic(() =>
  import("@/features/datarooms").then((m) => ({
    default: m.RoomsList,
  })),
);

export default function RoomsPageClient({
  slug: organizationSlug,
}: {
  slug: string;
}) {
  return <RoomsPageContent organizationSlug={organizationSlug} />;
}

function RoomsPageContent({ organizationSlug }: { organizationSlug: string }) {
  const { t } = useLingui();
  const search = useSearchQueryString();
  const activeTab = useMemo(() => {
    const tab = new URLSearchParams(search).get("tab");
    return tab === "archive" ? "archive" : "active";
  }, [search]);
  const isArchived = activeTab === "archive";

  const { organizationId, can } = useOrgIdentity();
  const canManageRoom = can("member");

  const activeRooms = useRooms({
    organizationSlug,
    organizationId,
    isArchived: false,
    enabled: !isArchived,
  });
  const archivedRooms = useRooms({
    organizationSlug,
    organizationId,
    isArchived: true,
    enabled: isArchived,
  });

  const { datarooms, isPending } = isArchived ? archivedRooms : activeRooms;

  const navigationItems = useMemo(() => {
    const buildTabHref = (tab: "active" | "archive") =>
      withTabHref(
        organizationDashboardPath(organizationSlug, "datarooms"),
        search,
        tab,
      );
    return [
      {
        label: t`Active`,
        href: buildTabHref("active"),
        active: activeTab === "active",
      },
      {
        label: t`Archived`,
        href: buildTabHref("archive"),
        active: activeTab === "archive",
      },
    ];
  }, [organizationSlug, activeTab, search, t]);

  return (
    <PageLayout
      title={t`Data Rooms`}
      size="full"
      subtitle={t`Create datarooms and manage your data`}
      navigationItems={navigationItems}
      primaryActions={
        !isArchived ? (
          <CreateRoomButton organizationSlug={organizationSlug} />
        ) : undefined
      }
    >
      <ScaffoldContainer>
        <ScaffoldSection isFullWidth className="flex flex-col first:pt-6!">
          <RoomsList
            datarooms={datarooms}
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            loading={!!isPending}
            isArchivedTab={isArchived}
            canManage={canManageRoom}
            onDataroomsMutate={() => {
              void invalidateOrgRooms(organizationSlug);
            }}
          />
        </ScaffoldSection>
      </ScaffoldContainer>
    </PageLayout>
  );
}
