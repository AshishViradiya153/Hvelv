"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { RoomTree } from "@/features/datarooms/components/RoomTree";
import {
  CreateFolderDialog,
  TrashFooter,
  TreeRowMenu,
  TreeTagsSection,
  useAttachTreeInstance,
  useFolderRowActions,
  useFolderTree,
  type TreeFolder,
} from "@/features/folders";
import { useOrgIdentity } from "@/features/organization";
import { DownloadsNavItem } from "@/features/viewer";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { fetcherSchema } from "@/lib/fetcher";
import { treeFolderSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions } from "@/lib/query/options";
import {
  apiRoomFolderBreadcrumbUrl,
  apiRoomFolderChildrenUrl,
} from "@/lib/utils/routes/apiRoutes";
import {
  clientSearchSuffix,
  deletedRootUrl,
  isDownloadsPathname,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";

import { useOptionalRoomReadOnly } from "./ShellContext";

const treeChildrenSchema = z.object({
  folders: z.array(treeFolderSchema).optional(),
});

const breadcrumbSchema = z.object({
  folders: z.array(z.object({ id: z.string().nullable() })),
});

interface TreeClientProps {
  organizationSlug: string;
  dataroomId: string;
  currentFolderId: string | null;
  initialFolders: TreeFolder[];
  deletedView?: boolean | undefined;
  tagIds?: string[] | undefined;
  isLoading?: boolean | undefined;
  sidebarStateOverride?: "expanded" | "collapsed" | undefined;
  onSidebarCollapseToggle?: (() => void) | undefined;
  isSidebarCollapsed?: boolean | undefined;
  inMobileSheet?: boolean | undefined;
}

function RoomTrashFooter({
  collapsed,
  organizationSlug,
  dataroomId,
  inTrash,
  inSheet,
}: {
  collapsed: boolean;
  organizationSlug: string;
  dataroomId: string;
  inTrash: boolean;
  inSheet?: boolean | undefined;
}) {
  const router = useRouter();
  const search = useSearchQueryString();

  const onToggle = useCallback(() => {
    const suffix = clientSearchSuffix(search);
    const href = inTrash
      ? roomUrlBySlug(organizationSlug, dataroomId)
      : deletedRootUrl(organizationSlug, dataroomId);
    router.replace(`${href}${suffix}`);
  }, [router, search, organizationSlug, dataroomId, inTrash]);

  return (
    <TrashFooter
      organizationSlug={organizationSlug}
      collapsed={collapsed}
      inTrash={inTrash}
      onToggle={onToggle}
      inSheet={inSheet}
    />
  );
}

export function TreeClient({
  organizationSlug,
  dataroomId,
  currentFolderId,
  initialFolders,
  deletedView = false,
  tagIds,
  isLoading,
  sidebarStateOverride,
  onSidebarCollapseToggle,
  isSidebarCollapsed,
  inMobileSheet,
}: TreeClientProps) {
  const treeContext = useFolderTree();
  const attachTreeRef = useAttachTreeInstance(treeContext?.setTreeInstance);
  const { organizationId } = useOrgIdentity();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const isDownloadsActive = isDownloadsPathname(pathname);

  const fetchAncestors = useCallback(async (): Promise<string[]> => {
    if (!currentFolderId) return [];
    const key = orgDataKey(
      apiRoomFolderBreadcrumbUrl(organizationSlug, dataroomId, currentFolderId),
      organizationSlug,
      organizationId ?? "",
    );
    if (!key) return [];
    const res = await queryClient.query(
      apiQueryOptions<{ folders: Array<{ id: string | null }> }>(
        key,
        "room-tree:breadcrumb",
        (url, init) => fetcherSchema(url, breadcrumbSchema, init),
      ),
    );
    return res.folders
      .map((f) => f.id)
      .filter((id): id is string => Boolean(id));
  }, [
    organizationSlug,
    organizationId,
    dataroomId,
    currentFolderId,
    queryClient,
  ]);

  const fetchChildren = useCallback(
    async (folderId: string) => {
      const key = orgDataKey(
        apiRoomFolderChildrenUrl(
          organizationSlug,
          dataroomId,
          folderId,
          deletedView,
          tagIds,
        ),
        organizationSlug,
        organizationId ?? "",
      );
      if (!key) return [];
      const res = await queryClient.query(
        apiQueryOptions<{ folders?: TreeFolder[] | undefined }>(
          key,
          "room-tree:children",
          (url, init) => fetcherSchema(url, treeChildrenSchema, init),
        ),
      );
      return res.folders ?? [];
    },
    [
      organizationSlug,
      organizationId,
      dataroomId,
      deletedView,
      tagIds,
      queryClient,
    ],
  );

  const roomReadOnly = useOptionalRoomReadOnly();
  const folderRowActions = useFolderRowActions({
    organizationSlug,
    organizationId: organizationId ?? "",
    activeFilter: deletedView ? "deleted" : "organization",
    isDataroom: true,
    dataroomId,
    readOnly: roomReadOnly,
  });

  if (!treeContext) {
    return null;
  }

  return (
    <>
      <RoomTree
        ref={attachTreeRef}
        organizationSlug={organizationSlug}
        dataroomId={dataroomId}
        deletedView={deletedView}
        currentFolderId={currentFolderId}
        initialFolders={initialFolders}
        lazyTree
        isLoading={isLoading}
        tagIds={tagIds}
        fetchChildren={fetchChildren}
        fetchAncestors={fetchAncestors}
        sidebarStateOverride={sidebarStateOverride}
        onSidebarCollapseToggle={onSidebarCollapseToggle}
        isSidebarCollapsed={isSidebarCollapsed}
        forceRootInactive={isDownloadsActive}
        treeTopContent={
          <DownloadsNavItem
            organizationSlug={organizationSlug}
            dataroomId={dataroomId}
            collapsed={Boolean(isSidebarCollapsed)}
          />
        }
        renderFolderActions={(folder) => (
          <TreeRowMenu
            options={folderRowActions.getTreeActionOptions(folder)}
            onAction={(action) =>
              folderRowActions.handleFolderAction(action, folder)
            }
          />
        )}
        treeInlineContent={
          <TreeTagsSection
            organizationSlug={organizationSlug}
            sidebarCollapsed={Boolean(isSidebarCollapsed)}
            canCreate={!deletedView}
          />
        }
        treeFooter={
          <RoomTrashFooter
            organizationSlug={organizationSlug}
            dataroomId={dataroomId}
            inTrash={deletedView}
            collapsed={Boolean(isSidebarCollapsed)}
            inSheet={inMobileSheet}
          />
        }
      />
      <CreateFolderDialog
        isOpen={folderRowActions.isCreateFolderOpen}
        onClose={folderRowActions.closeCreateDialog}
        organizationSlug={organizationSlug}
        parentFolderId={folderRowActions.createParentFolderId}
        activeFilter={deletedView ? "deleted" : "organization"}
        dataRoomId={dataroomId}
      />
      {folderRowActions.folderRowActionDialogs}
    </>
  );
}
