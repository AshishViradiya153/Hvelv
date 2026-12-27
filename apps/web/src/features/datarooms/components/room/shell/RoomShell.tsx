"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";

import { InlineEditableText } from "@/components/common/InlineEditableText";
import { PageLayout } from "@/components/layouts";
import { CreateTaskSheetProvider } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheetProvider";
import useRoom from "@/features/datarooms/hooks/rooms/useRoom";
import { TreeProvider } from "@/features/folders";
import { requireOrganizationId, useOrg } from "@/features/organization";
import { useRoomNav } from "@/hooks/layout/useRoomNav";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { updateRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { resolveGroupId } from "@/lib/utils/routes/dataroomRoutes";

import { RoomActions } from "./RoomActions";
import { RoomArchiveBanner } from "./RoomArchiveBanner";
import { ShellProvider } from "./ShellContext";
import { useRoomRedirect } from "./useRoomRedirect";

function isDocumentDetailPath(pathname: string | null | undefined): boolean {
  return /\/datarooms\/[^/]+\/documents\/[^/]+\/?$/.test(pathname ?? "");
}

export function RoomShell({
  organizationSlug,
  dataroomId,
  children,
}: {
  organizationSlug: string;
  dataroomId: string;
  children: ReactNode;
}) {
  const { t } = useLingui();
  const pathname = usePathname();
  const search = useSearchQueryString();
  const { can, organizationId } = useOrg();
  const canCreateGroup = can("admin");
  const canManageRoom = can("admin");
  const [isRenaming, setIsRenaming] = useState(false);

  const groupId = useMemo(
    () => resolveGroupId(pathname, new URLSearchParams(search).get("groupId")),
    [pathname, search],
  );

  const {
    dataroom,
    isPending: dataroomIsPending,
    error: dataroomError,
    refetch,
  } = useRoom({
    organizationSlug,
    organizationId,
    dataroomId,
  });

  const {
    isContentPage,
    isDownloadsPage,
    isGroupsListPage,
    isLinksPage,
    isAnalyticsPage,
    isAuditLogPage,
    isTasksPage,
    isQAPage,
    isSettingsPage,
    settingsTab,
  } = useRoomNav({ organizationSlug, dataroomId });

  const isGroupsArchivedView =
    isGroupsListPage && new URLSearchParams(search).get("archived") === "true";

  useRoomRedirect({
    dataroom,
    dataroomIsPending,
    dataroomError,
    organizationSlug,
  });

  const settingsHeader = useMemo(() => {
    switch (settingsTab) {
      case "members":
        return {
          title: t`Members`,
          subtitle: t`Manage who can see and access this dataroom`,
        };
      case "general":
      default:
        return {
          title: t`General`,
          subtitle: t`Manage your dataroom's general settings`,
        };
    }
  }, [settingsTab, t]);

  const saveDataroomName = useCallback(
    async (nextName: string) => {
      if (!dataroom) return;
      if (nextName === dataroom.name) return;

      setIsRenaming(true);
      try {
        const result = await updateRoom({
          dataRoomId: dataroom.id,
          name: nextName,
          organizationId: requireOrganizationId(
            organizationId ?? dataroom.organizationId,
          ),
        });
        if (result.success) {
          await invalidateOrgRooms(organizationSlug);
        } else {
          toast.error(result.error || t`Failed to rename dataroom`);
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t`Failed to rename dataroom`,
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [dataroom, organizationId, organizationSlug, t],
  );

  const subtitle = dataroom
    ? isSettingsPage
      ? settingsHeader.subtitle
      : isContentPage
        ? t`Manage your data room content`
        : isDownloadsPage
          ? t`Track and manage exports for this data room`
          : isGroupsListPage
            ? isGroupsArchivedView
              ? t`Restore or permanently delete archived viewer groups`
              : t`Create and manage viewer groups for your data room`
            : isLinksPage
              ? t`Manage links and permissions for your data room`
              : isAnalyticsPage
                ? t`View analytics and insights for your data room`
                : isAuditLogPage
                  ? t`View audit logs and activity history for your data room`
                  : isTasksPage
                    ? t`Track and manage tasks across your data room`
                    : isQAPage
                      ? t`Review questions from viewers and provide answers. Share common questions as FAQs to help visitors find answers quickly.`
                      : dataroom.description || t`Manage your data room`
    : "";

  const pageTitle = dataroom ? (
    isSettingsPage ? (
      settingsHeader.title
    ) : (
      <InlineEditableText
        value={dataroom.name}
        disabled={isRenaming || dataroom.isArchived}
        ariaLabel={t`Rename dataroom`}
        placeholder={t`Dataroom name`}
        className="min-w-0 flex-1"
        buttonClassName="px-1 py-0.5 text-base leading-snug sm:text-xl sm:leading-normal"
        textClassName="line-clamp-2 break-words"
        inputClassName="h-8 w-full max-w-md"
        editIconClassName="h-4 w-4"
        onCommit={saveDataroomName}
      />
    )
  ) : (
    ""
  );

  const sectionClassName = "pt-2! pb-0!";
  const chromeReady = Boolean(dataroom);

  const body: ReactNode = (
    <PageLayout
      title={
        chromeReady ? (
          pageTitle
        ) : (
          <span className="text-foreground text-xl font-semibold">
            {t`Data room`}
          </span>
        )
      }
      subtitle={chromeReady ? subtitle : t`Manage your data room`}
      size={isSettingsPage ? "small" : "full"}
      scaffoldSectionClassName={
        isGroupsListPage
          ? undefined
          : isSettingsPage
            ? "w-full pt-2 pb-6"
            : sectionClassName
      }
      primaryActions={
        chromeReady && dataroom ? (
          isSettingsPage ? undefined : (
            <RoomActions
              dataroom={dataroom}
              organizationSlug={organizationSlug}
              groupId={groupId}
              isTasksPage={isTasksPage}
              isQAPage={isQAPage}
              isGroupsListPage={isGroupsListPage}
              isGroupsArchivedView={isGroupsArchivedView}
              canCreateGroup={canCreateGroup}
            />
          )
        ) : isSettingsPage ? undefined : (
          <Button
            disabled
            icon={<Plus className="h-4 w-4" />}
            text={t`Create link`}
          />
        )
      }
    >
      {chromeReady && dataroom ? (
        <RoomArchiveBanner
          dataroom={dataroom}
          organizationSlug={organizationSlug}
          canManage={canManageRoom}
        />
      ) : null}
      {children}
    </PageLayout>
  );

  // Keep room contexts mounted on document pages so descendants can read shell state.
  if (isDocumentDetailPath(pathname)) {
    return (
      <TreeProvider>
        <ShellProvider
          dataroom={dataroom}
          organizationSlug={organizationSlug}
          refetch={refetch}
          isPending={dataroomIsPending}
        >
          {children}
        </ShellProvider>
      </TreeProvider>
    );
  }

  return (
    <TreeProvider>
      <ShellProvider
        dataroom={dataroom}
        organizationSlug={organizationSlug}
        refetch={refetch}
        isPending={dataroomIsPending}
      >
        <CreateTaskSheetProvider
          dataRoomId={dataroomId}
          organizationId={organizationId ?? dataroom?.organizationId ?? ""}
          organizationSlug={organizationSlug}
        >
          {body}
        </CreateTaskSheetProvider>
      </ShellProvider>
    </TreeProvider>
  );
}
