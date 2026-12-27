"use client";

import React, { useEffect, useImperativeHandle, useRef } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Folder } from "@hvelv/ui/components/icons";
import { useSidebar } from "@hvelv/ui/components/sidebar";
import { cn } from "@hvelv/ui/lib/utils";

import { SidebarEmptyState } from "@/components/common/SidebarEmptyState";
import { subscribeTreeInvalidation } from "@/features/content";
import { TreeRootRow } from "@/features/datarooms/components/RoomTree/rows/TreeRootRow";
import { useRoomTreeDataLoading } from "@/features/datarooms/components/RoomTree/state/useRoomTreeDataLoading";
import { useRoomTreeExpandToCurrent } from "@/features/datarooms/components/RoomTree/state/useRoomTreeExpandToCurrent";
import { useRoomTreeMutations } from "@/features/datarooms/components/RoomTree/state/useRoomTreeMutations";
import { useRoomTreeNavigation } from "@/features/datarooms/components/RoomTree/state/useRoomTreeNavigation";
import { useRoomTreeRendering } from "@/features/datarooms/components/RoomTree/state/useRoomTreeRendering";
import { useRoomTreeState } from "@/features/datarooms/components/RoomTree/state/useRoomTreeState";
import { useRoomTreeSync } from "@/features/datarooms/components/RoomTree/state/useRoomTreeSync";

import type { RoomTreeProps, RoomTreeRef as RoomTreeRefType } from "./types";

export function RoomTree(
  props: RoomTreeProps & { ref?: React.Ref<RoomTreeRefType> | undefined },
) {
  const { ref } = props;
  const { t } = useLingui();
  const isOrgDocumentsTree = props.organizationContentFilter != null;
  const isViewerMode = !!props.onFolderClick;
  const inTrash =
    props.deletedView || props.organizationContentFilter === "deleted";
  const rootLabel =
    props.rootLabel ??
    (inTrash ? t`Trash` : isOrgDocumentsTree ? t`All Documents` : t`Root`);
  const { state: sidebarStateFromContext, isMobile } = useSidebar();
  const sidebarState = props.sidebarStateOverride ?? sidebarStateFromContext;
  const isCollapsed = sidebarState === "collapsed";

  const state = useRoomTreeState({
    organizationSlug: props.organizationSlug,
    dataroomId: props.dataroomId,
    organizationContentFilter: props.organizationContentFilter,
    isOrgDocumentsTree,
    initialFolders: props.initialFolders,
    allFolders: props.allFolders,
    lazyTree: props.lazyTree,
    fetchChildren: props.fetchChildren,
    documentsByFolder: props.documentsByFolder,
    deletedView: props.deletedView,
    tagIds: props.tagIds,
  });

  const dataLoading = useRoomTreeDataLoading({
    lazyTree: props.lazyTree,
    allFolders: props.allFolders,
    fetchChildrenRef: state.fetchChildrenRef,
    nodesRef: state.nodesRef,
    commitTreeMutation: state.commitTreeMutation,
    lazyChildrenCache: state.lazyChildrenCache,
  });

  const mutations = useRoomTreeMutations({
    commitTreeMutation: state.commitTreeMutation,
  });

  const navigation = useRoomTreeNavigation({
    isViewerMode,
    organizationSlug: props.organizationSlug,
    dataroomId: props.dataroomId,
    organizationContentFilter: props.organizationContentFilter,
    deletedView: props.deletedView,
    lazyTree: props.lazyTree,
    onFolderClick: props.onFolderClick,
    onExpandedFoldersChange: props.onExpandedFoldersChange,
    nodesRef: state.nodesRef,
    setNodes: state.setNodes,
    fetchChildrenRef: state.fetchChildrenRef,
    loadFolderChildren: dataLoading.loadFolderChildren,
    runLazyChildrenRequest: dataLoading.runLazyChildrenRequest,
  });

  useRoomTreeSync({
    lazyTree: props.lazyTree,
    initialFolders: props.initialFolders,
    allFolders: props.allFolders,
    expandedFolderIds: props.expandedFolderIds,
    lazyChildrenCache: state.lazyChildrenCache,
    nodes: state.nodes,
    setNodes: state.setNodes,
    commitTreeMutation: state.commitTreeMutation,
    buildTreeFromAllFolders: state.buildTreeFromAllFolders,
  });

  useRoomTreeExpandToCurrent({
    currentFolderId: props.currentFolderId,
    fetchAncestors: props.fetchAncestors,
    fetchChildrenRef: state.fetchChildrenRef,
    nodesRef: state.nodesRef,
    nodesReady: state.nodes.size > 0,
    commitTreeMutation: state.commitTreeMutation,
  });

  // Refresh badges on tag change without resetting expansion.
  const { refreshFolderChildren } = dataLoading;
  const { tagIdsKey, lazyChildrenCache, nodesRef } = state;
  const prevTagIdsKeyRef = useRef(tagIdsKey);
  useEffect(() => {
    if (prevTagIdsKeyRef.current === tagIdsKey) {
      return;
    }
    prevTagIdsKeyRef.current = tagIdsKey;
    if (!props.lazyTree) {
      return;
    }
    lazyChildrenCache?.clear();
    for (const [id, node] of nodesRef.current) {
      if (node.isLoaded) {
        refreshFolderChildren(id);
      }
    }
  }, [
    tagIdsKey,
    props.lazyTree,
    lazyChildrenCache,
    nodesRef,
    refreshFolderChildren,
  ]);

  // A write from the table (or any other surface) must reach this mounted
  // tree too; refreshing the LRU alone leaves ghost rows behind.
  useEffect(() => {
    if (!props.lazyTree) return;
    return subscribeTreeInvalidation(() => {
      lazyChildrenCache?.clear();
      for (const [id, node] of nodesRef.current) {
        if (node.isLoaded) refreshFolderChildren(id);
      }
    });
  }, [props.lazyTree, lazyChildrenCache, nodesRef, refreshFolderChildren]);

  const rendering = useRoomTreeRendering({
    nodes: state.nodes,
    currentFolderId: props.currentFolderId,
    isViewerMode,
    isCollapsed,
    isMobile,
    lazyTree: props.lazyTree,
    allFolders: props.allFolders,
    documentsByFolder: props.documentsByFolder,
    sections: props.sections,
    foldersOnly: props.foldersOnly,
    rootFolders: state.rootFolders,
    toggleFolder: navigation.toggleFolder,
    expandFolder: navigation.expandFolder,
    navigateToFolder: navigation.navigateToFolder,
    renderFolderActions: props.renderFolderActions,
    forceRootInactive: props.forceRootInactive,
    isLoading: props.isLoading,
  });

  useImperativeHandle(
    ref,
    () => ({
      addFolder: mutations.addFolder,
      addFolders: mutations.addFolders,
      getExpandedFolders: state.getExpandedFolders,
      getParentFolderId: state.getParentFolderId,
      refreshFolderChildren: dataLoading.refreshFolderChildren,
    }),
    [
      mutations.addFolder,
      mutations.addFolders,
      state.getExpandedFolders,
      state.getParentFolderId,
      dataLoading.refreshFolderChildren,
    ],
  );

  const isTreeLoading = props.isLoading || rendering.isLoadingFolders;

  return (
    <div className="bg-muted/30 flex h-full min-h-0 flex-col">
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto",
          isCollapsed && "flex flex-col items-center gap-0.5",
        )}
      >
        {props.treeTopContent ? (
          <div className="mb-1">{props.treeTopContent}</div>
        ) : null}

        <TreeRootRow
          flags={{
            collapsed: isCollapsed,
            mobile: isMobile,
            rootCurrent: rendering.rootCurrent,
            sidebarCollapseActive: props.isSidebarCollapsed ?? false,
          }}
          rootLabel={rootLabel}
          trash={inTrash}
          onSidebarCollapseToggle={props.onSidebarCollapseToggle}
          onNavigate={navigation.navigateToRoot}
        />

        {isCollapsed ? null : rendering.sortedRootItems.length === 0 &&
          !isTreeLoading ? (
          <SidebarEmptyState icon={Folder} title={<Trans>No folders</Trans>} />
        ) : (
          rendering.renderLevel(null, state.rootFolders, 0)
        )}

        {!isCollapsed && props.treeInlineContent ? (
          <div className="mt-2">{props.treeInlineContent}</div>
        ) : null}
      </div>
      {props.treeFooter ? (
        <div className="border-sidebar-border bg-muted/20 shrink-0 border-t px-1 py-1">
          {props.treeFooter}
        </div>
      ) : null}
    </div>
  );
}

RoomTree.displayName = "RoomTree";
