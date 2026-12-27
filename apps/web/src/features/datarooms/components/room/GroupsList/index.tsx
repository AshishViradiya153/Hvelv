"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Users } from "@hvelv/ui/components/icons";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { ResourceErrorStateCard } from "@/components/common/ResourceErrorStateCard";
import { CreateGroupButton } from "@/features/datarooms/components/room/groups/CreateGroupButton";
import { useGroupActions } from "@/features/sharing";

import { Dialogs } from "./Dialogs";
import { GroupsStatsGrid } from "./GroupsStatsGrid";
import { GroupsToolbar } from "./GroupsToolbar";
import { useGroupsList } from "./useGroupsList";
import { GroupsGridView } from "./views/GroupsGridView";
import { GroupsListView } from "./views/GroupsListView";

interface GroupsListProps {
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  isLoading?: boolean | undefined;
}

export function GroupsList({
  organizationSlug,
  dataRoomId,
  organizationId,
  isLoading = false,
}: GroupsListProps) {
  const { t } = useLingui();
  const state = useGroupsList({ organizationSlug, dataRoomId, organizationId });
  const { archive, unarchive, update, remove } = useGroupActions({
    organizationSlug,
    organizationId,
  });

  const search = state.search;

  const hasAnyGroups = state.groups.length > 0;
  const hasCustomFilters = Boolean(
    state.filterTagIds.length > 0 ||
    state.created.fromIso ||
    state.created.toIso,
  );
  const filterEmpty =
    hasAnyGroups &&
    state.filtered.length === 0 &&
    (!!state.search || hasCustomFilters);

  const emptyTitle = !hasAnyGroups
    ? state.isArchived
      ? t`No archived groups`
      : t`No groups yet`
    : filterEmpty
      ? t`No groups match your filters`
      : t`No groups found`;

  const emptyDescription = !hasAnyGroups
    ? state.isArchived
      ? t`Archived groups appear here until you restore or permanently delete them.`
      : t`Get started by creating your first group to organize viewers and manage access to your dataroom.`
    : filterEmpty
      ? [
          search ? t`Nothing matches "${search}".` : null,
          hasCustomFilters ? t`Try clearing the filters or adjust them.` : null,
        ]
          .filter(Boolean)
          .join(" ")
      : t`No groups match "${search}". Try adjusting your search terms.`;

  const archivedGroupName = state.groupToArchive?.name ?? "";
  const archiveDescription = state.groupToArchive
    ? state.groupToArchive.archivedAt
      ? t`Restore "${archivedGroupName}" to the active groups list? Viewers will regain access through links using this group.`
      : t`Archive "${archivedGroupName}"? Viewers will lose access through this group until you restore it.`
    : t`Archive this group? Viewers will lose access through it until you restore it.`;

  const deletingGroupName = state.groupToDelete?.name ?? "";
  const deleteDescription = state.groupToDelete
    ? t`This will permanently delete the archived group "${deletingGroupName}", its members, its permissions, and every link assigned to it. This cannot be undone.`
    : t`This will permanently delete the archived group. This cannot be undone.`;

  const handleRenameSubmit = useCallback(
    async (name: string) => {
      if (!state.groupToRename) {
        return { success: false, error: t`No group selected` };
      }
      return update({
        groupId: state.groupToRename.id,
        name,
      });
    },
    [state.groupToRename, t, update],
  );

  const handleRenameSuccess = useCallback(
    (data?: { id: string; name: string }) => {
      if (!data) return;
      state.updatePinnedGroupName(data.id, data.name);
    },
    [state],
  );

  const handleArchiveConfirm = useCallback(() => {
    if (!state.groupToArchive) return Promise.resolve({ success: false });
    const group = state.groupToArchive;
    const isArchived = Boolean(group.archivedAt);
    const action = isArchived ? unarchive : archive;
    return action(group.id).then((result) => {
      if (result.success && !isArchived) {
        state.unpinGroup(group.id);
      }
      return result;
    });
  }, [archive, state, unarchive]);

  const handleDeleteConfirm = useCallback(() => {
    const groupToDelete = state.groupToDelete;
    if (!groupToDelete) return Promise.resolve({ success: false });
    return remove(groupToDelete.id).then((result) => {
      if (result.success) {
        state.unpinGroup(groupToDelete.id);
      }
      return result;
    });
  }, [state, remove]);

  const showSkeleton =
    isLoading || (state.isPending && state.groups.length === 0);
  const canAccessGroups = true;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <SegmentedControl
          type="single"
          value={state.isArchived ? "archived" : "active"}
          onValueChange={(value) => {
            if (value) state.setArchived(value === "archived");
          }}
          aria-label={t`Group status`}
        >
          <SegmentedControlItem value="active" aria-label={t`Active groups`}>
            {t`Active`}
          </SegmentedControlItem>
          <SegmentedControlItem
            value="archived"
            aria-label={t`Archived groups`}
          >
            {t`Archived`}
          </SegmentedControlItem>
        </SegmentedControl>
      </div>

      {state.error ? (
        <ResourceErrorStateCard onRetry={() => void state.refetch()} />
      ) : (
        <>
          <div className="border-border mb-6 border-b pb-4 sm:mb-8 sm:pb-6">
            <GroupsStatsGrid
              totalGroups={state.groups.length}
              totalMembers={state.aggregateCounts.members}
              totalLinks={state.aggregateCounts.links}
              securityLevel={state.securityLevel}
              canAccessGroups={canAccessGroups}
              loading={showSkeleton}
            />
          </div>

          {hasAnyGroups || showSkeleton ? (
            <GroupsToolbar
              onSearchChange={state.setSearch}
              created={state.created}
              tags={state.tagOptions}
              selectedTagIds={state.filterTagIds}
              onTagToggle={state.handleTagFilterToggle}
              onClearAll={() => {
                state.created.clearDateFilter();
                state.setFilterTagIds([]);
              }}
              viewMode={state.viewMode}
              onViewModeChange={state.setViewMode}
            />
          ) : null}

          <div className="space-y-4">
            {!showSkeleton && state.filtered.length === 0 ? (
              <EmptyStateCard
                icon={Users}
                title={emptyTitle}
                description={emptyDescription}
              >
                {!hasAnyGroups &&
                !state.readOnly &&
                !state.isArchived &&
                state.canManageGroups ? (
                  <CreateGroupButton
                    dataRoomId={dataRoomId}
                    organizationId={organizationId}
                    organizationSlug={organizationSlug}
                  />
                ) : filterEmpty ? (
                  <>
                    {state.filterTagIds.length > 0 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        text={t`Clear tag filter`}
                        onClick={() => state.setFilterTagIds([])}
                      />
                    ) : null}
                    {state.search ? (
                      <Button
                        variant="outline"
                        size="sm"
                        text={t`Clear search`}
                        onClick={() => {
                          state.clearSearchFromUrl();
                          state.setSearch("");
                        }}
                      />
                    ) : null}
                  </>
                ) : null}
              </EmptyStateCard>
            ) : state.viewMode === "grid" ? (
              <GroupsGridView
                groups={state.filtered}
                tagById={state.tagById}
                isPinned={state.isPinned}
                onOpen={state.openGroup}
                getRowActionOptions={state.getRowActionOptions}
                onRowAction={state.handleRowAction}
                activeTagIds={state.filterTagIdSet}
                onTagToggle={state.handleTagFilterToggle}
                isLoading={showSkeleton}
              />
            ) : (
              <GroupsListView
                groups={state.filtered}
                tagById={state.tagById}
                isPinned={state.isPinned}
                onOpen={state.openGroup}
                getRowActionOptions={state.getRowActionOptions}
                onRowAction={state.handleRowAction}
                activeTagIds={state.filterTagIdSet}
                onTagToggle={state.handleTagFilterToggle}
                isLoading={showSkeleton}
              />
            )}
          </div>
        </>
      )}

      <Dialogs
        assignTagsFlow={state.assignTagsFlow}
        refresh={state.refresh}
        isRenameOpen={state.isRenameOpen}
        groupToRename={state.groupToRename}
        onRenameClose={() => {
          state.setRenameOpen(false);
          state.setGroupToRename(null);
        }}
        onRenameSubmit={handleRenameSubmit}
        onRenameSuccess={handleRenameSuccess}
        isDeleteOpen={state.isDeleteOpen}
        groupToDelete={state.groupToDelete}
        onDeleteClose={() => {
          state.setDeleteOpen(false);
          state.setGroupToDelete(null);
        }}
        deleteDescription={deleteDescription}
        onDeleteConfirm={handleDeleteConfirm}
        isArchiveOpen={state.isArchiveOpen}
        isArchived={Boolean(state.groupToArchive?.archivedAt)}
        archiveDescription={archiveDescription}
        onArchiveClose={() => {
          state.setArchiveOpen(false);
          state.setGroupToArchive(null);
        }}
        onArchiveConfirm={handleArchiveConfirm}
      />
    </>
  );
}
