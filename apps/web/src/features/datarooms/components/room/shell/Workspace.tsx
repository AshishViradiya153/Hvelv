"use client";

import { useMemo } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";

import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import {
  ContentDialogsProvider,
  ContentEmptyProvider,
  Section,
  TreeSplit,
} from "@/features/content";
import { GlobalDropTarget, MoveScope, useTreeRoot } from "@/features/folders";
import { useOrg } from "@/features/organization";
import { useTagFilterNavigation } from "@/features/tags";
import { DownloadsCenter } from "@/features/viewer";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import type { ContentFilter } from "@/lib/constants";
import { treeCollapsedKey } from "@/lib/treeSidebar";
import {
  isDeletedPathname,
  isDownloadsPathname,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";

import { useOptionalRoomReadOnly } from "./ShellContext";
import { TreeClient } from "./TreeClient";

export function Workspace() {
  return <WorkspaceContent />;
}

function WorkspaceContent() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const organizationSlug = String(params["slug"]);
  const dataroomId = String(params["id"]);
  const { organizationId } = useOrg();
  const folderId = useOpenFolderId();
  const deletedRoute = useMemo(() => isDeletedPathname(pathname), [pathname]);
  const isMobile = useIsMobile();

  const [collapsed, setCollapsed] = useLocalStorageQuery<boolean>(
    treeCollapsedKey({ organizationSlug, dataroomId }),
    false,
  );

  const tagIds = useTagFilterNavigation().selectedTagIds;

  const { folders, isPending: treeIsPending } = useTreeRoot({
    organizationSlug,
    organizationId,
    dataroomId,
    deletedView: deletedRoute,
    tagIds,
  });

  const activeFilter: ContentFilter = deletedRoute ? "deleted" : "organization";
  const treeSk = treeIsPending && folders.length === 0;

  const context = {
    type: "dataroom" as const,
    dataroomId,
    organizationSlug,
    organizationId: organizationId ?? "",
  };

  const roomReadOnly = useOptionalRoomReadOnly();
  const moveProps = {
    organizationSlug,
    organizationId: organizationId ?? "",
    isDataroom: true as const,
    dataroomId,
    activeFilter,
    readOnly: roomReadOnly,
  };

  const renderTree = (opts: {
    sidebarStateOverride: "expanded" | "collapsed";
    onSidebarCollapseToggle?: (() => void) | undefined;
    isSidebarCollapsed?: boolean | undefined;
    inMobileSheet?: boolean | undefined;
  }) => (
    <TreeClient
      organizationSlug={organizationSlug}
      dataroomId={dataroomId}
      currentFolderId={folderId}
      initialFolders={folders}
      deletedView={deletedRoute}
      tagIds={tagIds}
      isLoading={treeSk}
      sidebarStateOverride={opts.sidebarStateOverride}
      onSidebarCollapseToggle={opts.onSidebarCollapseToggle}
      isSidebarCollapsed={opts.isSidebarCollapsed}
      inMobileSheet={opts.inMobileSheet}
    />
  );

  const mobileTree = (
    <MoveScope {...moveProps}>
      {renderTree({
        sidebarStateOverride: "expanded",
        inMobileSheet: true,
      })}
    </MoveScope>
  );

  const section = (
    <Section
      organizationSlug={organizationSlug}
      context={context}
      activeFilter={activeFilter}
      mobileTree={mobileTree}
    />
  );

  const panel = isDownloadsPathname(pathname);
  const content = panel ? (
    <DownloadsCenter
      dataroomId={dataroomId}
      onBack={() => router.replace(roomUrlBySlug(organizationSlug, dataroomId))}
    />
  ) : (
    section
  );

  return (
    <ContentDialogsProvider organizationSlug={organizationSlug}>
      <GlobalDropTarget
        folderId={folderId}
        context={context}
        disabled={deletedRoute || roomReadOnly}
      >
        <ContentEmptyProvider>
          <MoveScope {...moveProps}>
            <TreeSplit
              isMobile={isMobile}
              collapsed={collapsed}
              treeId="dataroom-tree"
              sizes={{ defaultSize: 20, minSize: 15, maxSize: 40 }}
              tree={renderTree({
                sidebarStateOverride: collapsed ? "collapsed" : "expanded",
                onSidebarCollapseToggle: () => setCollapsed((v) => !v),
                isSidebarCollapsed: collapsed,
              })}
              content={content}
            />
          </MoveScope>
        </ContentEmptyProvider>
      </GlobalDropTarget>
    </ContentDialogsProvider>
  );
}
