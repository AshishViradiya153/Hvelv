"use client";

import { useLingui } from "@lingui/react/macro";

import { LayoutGrid, List } from "@hvelv/ui/components/icons";
import { SearchPersisted } from "@hvelv/ui/components/searchPersisted";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { RenameItemDialog } from "@/components/common/RenameItemDialog";
import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { AssignTagsDialogHost } from "@/features/tags";
import { updateRoom } from "@/lib/actions/room";
import type { OrgScope } from "@/lib/query/orgScope";

import { ArchiveRoomDialog } from "../ArchiveRoomDialog";
import { DataroomsFiltersButton } from "../DataroomsFiltersButton";
import { DataroomGridCard } from "./DataroomGridCard";
import { DataroomListRow } from "./DataroomListRow";
import { RoomsEmptyState } from "./RoomsEmptyState";
import { RoomsStatsGrid } from "./RoomsStatsGrid";
import { useRoomsList } from "./useRoomsList";

function DataroomRowSkeleton() {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Skeleton className="size-9 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-20" />
      </div>
      <Skeleton className="h-3 w-16" />
    </li>
  );
}

function DataroomCardSkeleton() {
  return (
    <div className="border-border flex flex-col rounded-lg border p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="mt-3 h-5 w-24" />
    </div>
  );
}

type RoomsListProps = OrgScope & {
  datarooms: Room[];
  loading?: boolean | undefined;
  isArchivedTab?: boolean | undefined;
  canManage?: boolean | undefined;
  ownerId?: string | null | undefined;
  onOwnerChange?: ((ownerId: string | null) => void) | undefined;
  onDataroomsMutate?: (() => void) | undefined;
};

export function RoomsList({
  datarooms,
  organizationSlug,
  organizationId,
  loading = false,
  isArchivedTab = false,
  canManage = false,
  ownerId = null,
  onOwnerChange,
  onDataroomsMutate,
}: RoomsListProps) {
  const { t } = useLingui();
  const rooms = useRoomsList(
    datarooms,
    organizationSlug,
    ownerId,
    onOwnerChange,
    organizationId,
  );
  const { search } = rooms;

  const getRoomTags = (dataroom: Room) =>
    dataroom.tagIds.flatMap((id) => {
      const tag = rooms.tagById.get(id);
      return tag ? [tag] : [];
    });

  const getRoomHandlers = (dataroom: Room) => ({
    onOpen: () => rooms.openDataroom(dataroom.id),
    onTagToggle: rooms.handleTagFilterToggle,
    onRename: () => {
      rooms.setDataroomToRename(dataroom);
      rooms.setRenameOpen(true);
    },
    onAssignTags: () => rooms.openAssignTagsDialog(dataroom),
    onTogglePin: () =>
      rooms.togglePinRoom({ id: dataroom.id, name: dataroom.name }),
    onArchive: () => {
      rooms.setRoomToArchive(dataroom);
      rooms.setArchiveOpen(true);
    },
  });

  const showingSkeleton = loading && datarooms.length === 0;

  const hasAnyDatarooms = datarooms.length > 0;
  const hasCustomFilters = Boolean(
    rooms.filterTagIds.length > 0 ||
    rooms.ownerController.isActive ||
    rooms.created.isActive,
  );
  const filterEmpty =
    hasAnyDatarooms &&
    rooms.filtered.length === 0 &&
    (!!search || hasCustomFilters);

  const emptyTitle = !hasAnyDatarooms
    ? isArchivedTab
      ? t`No archived data rooms`
      : t`No data rooms yet`
    : filterEmpty
      ? t`No data rooms match your filters`
      : t`No data rooms found`;

  const emptyDescription = !hasAnyDatarooms
    ? isArchivedTab
      ? t`Archived data rooms will appear here.`
      : t`Get started by creating your first data room to organize and share your documents securely.`
    : filterEmpty
      ? [
          search ? t`Nothing matches "${search}".` : null,
          hasCustomFilters ? t`Try clearing the filters or adjust them.` : null,
        ]
          .filter(Boolean)
          .join(" ")
      : t`No data rooms match "${search}". Try adjusting your search terms.`;

  const activeClearFilters: Array<"tags" | "search"> = [];
  if (rooms.filterTagIds.length > 0) activeClearFilters.push("tags");
  if (rooms.search) activeClearFilters.push("search");

  return (
    <>
      <div className="border-border mb-6 border-b pb-4 sm:mb-8 sm:pb-6">
        <RoomsStatsGrid
          totalRooms={datarooms.length}
          totalDocuments={rooms.aggregateCounts.documents}
          totalFolders={rooms.aggregateCounts.folders}
          securityLevel={rooms.securityLevel}
          loading={showingSkeleton}
        />
      </div>

      {datarooms.length > 0 || showingSkeleton ? (
        <div className="mb-4 flex flex-row justify-between gap-3">
          <div className="min-w-0 sm:max-w-md">
            <SearchPersisted
              urlParam="search"
              placeholder={t`Search data rooms...`}
              onChangeDebounced={rooms.setSearch}
              debounceTimeoutMs={300}
            />
          </div>
          <div className="flex items-center gap-2">
            <div
              aria-busy={showingSkeleton || undefined}
              inert={showingSkeleton}
              className={
                showingSkeleton ? "pointer-events-none opacity-60" : undefined
              }
            >
              <DataroomsFiltersButton
                created={rooms.created}
                owner={rooms.ownerController}
                members={rooms.members}
                tags={rooms.assignTagsFlow.tagOptions}
                selectedTagIds={rooms.filterTagIds}
                onTagToggle={rooms.handleTagFilterToggle}
                onClearAll={() => {
                  rooms.created.clearDateFilter();
                  rooms.ownerController.clear();
                  rooms.setFilterTagIds([]);
                }}
              />
            </div>
            <SegmentedControl
              type="single"
              value={rooms.viewMode}
              onValueChange={(value) => {
                if (value) {
                  rooms.setViewMode(value as "list" | "grid");
                }
              }}
              aria-label={t`View mode`}
            >
              <SegmentedControlItem
                value="list"
                icon={<List className="h-4 w-4" />}
                aria-label={t`List view`}
                tooltip={t`List view`}
                className="px-2"
              />
              <SegmentedControlItem
                value="grid"
                icon={<LayoutGrid className="h-4 w-4" />}
                aria-label={t`Grid view`}
                tooltip={t`Grid view`}
                className="px-2"
              />
            </SegmentedControl>
          </div>
        </div>
      ) : null}
      <div className="space-y-4">
        {!showingSkeleton && rooms.filtered.length === 0 ? (
          <RoomsEmptyState
            title={emptyTitle}
            description={emptyDescription}
            hasAnyDatarooms={hasAnyDatarooms}
            isArchivedTab={isArchivedTab}
            organizationSlug={organizationSlug}
            clearFilters={activeClearFilters}
            onClearTags={() => rooms.setFilterTagIds([])}
            onClearSearch={() => {
              rooms.clearSearchFromUrl();
              rooms.setSearch("");
            }}
          />
        ) : rooms.viewMode === "grid" ? (
          <div
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
            aria-busy={showingSkeleton || undefined}
          >
            {showingSkeleton
              ? Array.from({ length: 3 }).map((_, index) => (
                  <DataroomCardSkeleton key={`dataroom-card-skel-${index}`} />
                ))
              : rooms.filtered.map((dataroom) => {
                  const pinned = rooms.isPinned(dataroom.id);
                  const roomTags = getRoomTags(dataroom);
                  const handlers = getRoomHandlers(dataroom);
                  return (
                    <DataroomGridCard
                      key={dataroom.id}
                      dataroom={dataroom}
                      pinned={pinned}
                      roomTags={roomTags}
                      filterTagIdSet={rooms.filterTagIdSet}
                      isArchivedTab={isArchivedTab}
                      canManage={canManage}
                      {...handlers}
                    />
                  );
                })}
          </div>
        ) : (
          <ul
            className="divide-border border-border divide-y overflow-hidden rounded-lg border"
            aria-busy={showingSkeleton || undefined}
          >
            {showingSkeleton
              ? Array.from({ length: 3 }).map((_, index) => (
                  <DataroomRowSkeleton key={`dataroom-row-skel-${index}`} />
                ))
              : rooms.filtered.map((dataroom) => {
                  const pinned = rooms.isPinned(dataroom.id);
                  const roomTags = getRoomTags(dataroom);
                  const handlers = getRoomHandlers(dataroom);
                  return (
                    <DataroomListRow
                      key={dataroom.id}
                      dataroom={dataroom}
                      pinned={pinned}
                      roomTags={roomTags}
                      filterTagIdSet={rooms.filterTagIdSet}
                      isArchivedTab={isArchivedTab}
                      canManage={canManage}
                      {...handlers}
                    />
                  );
                })}
          </ul>
        )}
      </div>

      <AssignTagsDialogHost
        session={rooms.assignTagsFlow.session}
        tagOptions={rooms.assignTagsFlow.tagOptions}
        handleCreateTag={rooms.assignTagsFlow.handleCreateTag}
        isAssignTagsPending={rooms.assignTagsFlow.isAssignTagsPending}
        onClose={rooms.assignTagsFlow.close}
        saveTagIdsMany={rooms.assignTagsFlow.saveTagIdsMany}
        onAfterSave={() => onDataroomsMutate?.()}
        LimitDialog={rooms.assignTagsFlow.LimitDialog}
      />

      <RenameItemDialog
        isOpen={rooms.isRenameOpen}
        onClose={() => {
          rooms.setRenameOpen(false);
          rooms.setDataroomToRename(null);
        }}
        defaultName={rooms.dataroomToRename?.name ?? ""}
        title={t`Edit data room name`}
        label={t`Data room name`}
        placeholder={t`Enter data room name`}
        submitButtonText={t`Save`}
        itemType="dataroom"
        itemLabel={t`data room`}
        onSubmit={async ({ name }) => {
          if (!rooms.dataroomToRename) {
            return { success: false, error: t`No data room selected` };
          }
          if (!organizationId) {
            return { success: false, error: t`Organization not ready` };
          }
          return updateRoom({
            dataRoomId: rooms.dataroomToRename.id,
            name,
            organizationId,
          });
        }}
        onSuccess={(data) => {
          if (!data) return;
          rooms.updatePinnedRoomName(data.id, data.name);
          onDataroomsMutate?.();
        }}
      />

      {organizationId ? (
        <ArchiveRoomDialog
          isOpen={rooms.isArchiveOpen}
          onClose={() => {
            rooms.setArchiveOpen(false);
            rooms.setRoomToArchive(null);
          }}
          room={rooms.roomToArchive ?? undefined}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          isArchived={isArchivedTab}
          onSuccess={() => {
            if (!isArchivedTab && rooms.roomToArchive) {
              rooms.unpinRoom(rooms.roomToArchive.id);
            }
            onDataroomsMutate?.();
          }}
        />
      ) : null}
    </>
  );
}
