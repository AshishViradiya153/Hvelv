"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import { FileText, FolderLock } from "@hvelv/ui/components/icons";

import { PowerIcon, useAdvancedGate } from "@/features/billing";
import { RoomTree } from "@/features/datarooms";
import { CreateFolderDialog } from "@/features/folders/components/CreateFolderDialog";
import type { TreeFolder } from "@/features/folders/hooks/useTreeRoot";
import { useOrgIdentity } from "@/features/organization";
import { DownloadsNavItem } from "@/features/viewer";
import type { ContentFilter } from "@/lib/constants";
import { fetcherSchema } from "@/lib/fetcher";
import {
  breadcrumbResponseSchema,
  treeChildrenResponseSchema,
} from "@/lib/query/folderTreeSchema";
import { apiQueryOptions } from "@/lib/query/options";
import {
  apiOrgFolderChildrenUrl,
  apiOrgNodesBreadcrumbUrl,
  apiPersonalChildrenUrl,
  personalBreadcrumbUrl,
} from "@/lib/utils/routes/apiRoutes";
import {
  getOrgDocsRootUrl,
  getPersonalDocsRootUrl,
  getPersonalFolderUrl,
  getPersonalTrashUrl,
  isOrgDownloadsPathname,
  isPersonalDownloadsPathname,
} from "@/lib/utils/routes/orgDocumentsRoutes";

import { useFolderRowActions } from "../hooks/useFolderRowActions";
import { useAttachTreeInstance, useFolderTree } from "../tree/Context";
import { SpaceNavItem } from "./SpaceNavItem";
import { TrashFooter } from "./TrashFooter";
import { TreeRowMenu } from "./TreeRowMenu";
import { TreeTagsSection } from "./TreeTagsSection";

function OrgTrashFooter({
  organizationSlug,
  activeFilter,
  space = "library",
  collapsed,
  inSheet,
}: {
  organizationSlug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  collapsed: boolean;
  inSheet?: boolean | undefined;
}) {
  const router = useRouter();
  const inTrash = activeFilter === "deleted";

  const onToggle = useCallback(() => {
    if (space === "personal") {
      router.replace(
        inTrash
          ? getPersonalDocsRootUrl(organizationSlug)
          : getPersonalTrashUrl(organizationSlug),
      );
      return;
    }
    const filter: ContentFilter = inTrash ? "organization" : "deleted";
    router.replace(getOrgDocsRootUrl(organizationSlug, filter));
  }, [inTrash, organizationSlug, router, space]);

  return (
    <TrashFooter
      organizationSlug={organizationSlug}
      collapsed={collapsed}
      inTrash={inTrash}
      onToggle={onToggle}
      inSheet={inSheet}
      bypassGate={space === "personal"}
    />
  );
}

export function OrgTreeClient({
  organizationSlug,
  activeFilter,
  space = "library",
  currentFolderId,
  initialFolders,
  tagIds,
  isLoading,
  sidebarStateOverride,
  onSidebarCollapseToggle,
  isSidebarCollapsed,
  inMobileSheet,
}: {
  organizationSlug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  currentFolderId: string | null;
  initialFolders: TreeFolder[];
  tagIds?: string[] | undefined;
  isLoading?: boolean | undefined;
  sidebarStateOverride?: "expanded" | "collapsed" | undefined;
  onSidebarCollapseToggle?: (() => void) | undefined;
  isSidebarCollapsed?: boolean | undefined;
  inMobileSheet?: boolean | undefined;
}) {
  const { t } = useLingui();
  const treeContext = useFolderTree();
  const attachTreeRef = useAttachTreeInstance(treeContext?.setTreeInstance);
  const { organizationId } = useOrgIdentity();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const router = useRouter();
  const isPersonal = space === "personal";
  const isTrash = activeFilter === "deleted";
  const isDownloadsActive = isPersonal
    ? isPersonalDownloadsPathname(pathname)
    : isOrgDownloadsPathname(pathname) &&
      !isPersonalDownloadsPathname(pathname);
  const personalGate = useAdvancedGate(
    organizationSlug,
    "personalSpace",
    !isPersonal,
  );
  const personalLocked = personalGate.locked && personalGate.dataReady;

  const fetchAncestors = useCallback(async (): Promise<string[]> => {
    if (!currentFolderId) return [];
    const key = orgDataKey(
      isPersonal
        ? personalBreadcrumbUrl(activeFilter, currentFolderId)
        : apiOrgNodesBreadcrumbUrl(
            organizationSlug,
            activeFilter,
            currentFolderId,
          ),
      organizationSlug,
      organizationId ?? "",
    );
    if (!key) return [];
    const res = await queryClient.query(
      apiQueryOptions<{ folders: Array<{ id: string | null }> }>(
        key,
        "org-tree:breadcrumb",
        (url, init) => fetcherSchema(url, breadcrumbResponseSchema, init),
      ),
    );
    return res.folders
      .map((f) => f.id)
      .filter((id): id is string => Boolean(id));
  }, [
    organizationSlug,
    organizationId,
    activeFilter,
    currentFolderId,
    isPersonal,
    queryClient,
  ]);

  const fetchChildren = useCallback(
    async (folderId: string) => {
      const key = orgDataKey(
        isPersonal
          ? apiPersonalChildrenUrl(activeFilter, folderId, tagIds)
          : apiOrgFolderChildrenUrl(
              organizationSlug,
              activeFilter,
              folderId,
              tagIds,
            ),
        organizationSlug,
        organizationId ?? "",
      );
      if (!key) return [];
      const res = await queryClient.query(
        apiQueryOptions<{ folders?: TreeFolder[] | undefined }>(
          key,
          "org-tree:children",
          (url, init) => fetcherSchema(url, treeChildrenResponseSchema, init),
        ),
      );
      return res.folders ?? [];
    },
    [
      organizationSlug,
      organizationId,
      activeFilter,
      tagIds,
      isPersonal,
      queryClient,
    ],
  );

  const folderRowActions = useFolderRowActions({
    organizationSlug,
    organizationId: organizationId ?? "",
    activeFilter,
    isDataroom: false,
    space,
  });

  if (!treeContext) {
    return null;
  }

  return (
    <>
      <RoomTree
        ref={attachTreeRef}
        organizationSlug={organizationSlug}
        organizationContentFilter={activeFilter}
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
        rootLabel={
          isPersonal ? (isTrash ? t`Trash` : t`Personal Documents`) : undefined
        }
        forceRootInactive={isDownloadsActive}
        onFolderClick={
          isPersonal
            ? (folderId) =>
                router.push(
                  folderId
                    ? getPersonalFolderUrl(organizationSlug, folderId, {
                        inTrash: isTrash,
                      })
                    : isTrash
                      ? getPersonalTrashUrl(organizationSlug)
                      : getPersonalDocsRootUrl(organizationSlug),
                )
            : undefined
        }
        treeTopContent={
          <div className="space-y-0.5">
            <DownloadsNavItem
              organizationSlug={organizationSlug}
              space={space}
              collapsed={Boolean(isSidebarCollapsed)}
            />
            {isPersonal ? (
              <SpaceNavItem
                destSpace="library"
                href={getOrgDocsRootUrl(organizationSlug, "organization")}
                label={t`All Documents`}
                icon={FileText}
                active={false}
                collapsed={Boolean(isSidebarCollapsed)}
              />
            ) : (
              <SpaceNavItem
                destSpace="personal"
                locked={personalLocked}
                href={getPersonalDocsRootUrl(organizationSlug)}
                label={t`Personal Documents`}
                icon={FolderLock}
                active={false}
                collapsed={Boolean(isSidebarCollapsed)}
                trailing={
                  personalLocked ? (
                    <PowerIcon className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                  ) : undefined
                }
                onClick={
                  personalLocked
                    ? (event) => {
                        event.preventDefault();
                        personalGate.guard(() => undefined);
                      }
                    : undefined
                }
              />
            )}
          </div>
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
          isPersonal ? undefined : (
            <TreeTagsSection
              organizationSlug={organizationSlug}
              sidebarCollapsed={Boolean(isSidebarCollapsed)}
              canCreate={activeFilter !== "deleted"}
            />
          )
        }
        treeFooter={
          <OrgTrashFooter
            organizationSlug={organizationSlug}
            activeFilter={activeFilter}
            space={space}
            collapsed={Boolean(isSidebarCollapsed)}
            inSheet={inMobileSheet}
          />
        }
      />
      {personalGate.LimitDialog}
      <CreateFolderDialog
        isOpen={folderRowActions.isCreateFolderOpen}
        onClose={folderRowActions.closeCreateDialog}
        organizationSlug={organizationSlug}
        parentFolderId={folderRowActions.createParentFolderId}
        activeFilter={activeFilter}
        space={space}
      />
      {folderRowActions.folderRowActionDialogs}
    </>
  );
}
