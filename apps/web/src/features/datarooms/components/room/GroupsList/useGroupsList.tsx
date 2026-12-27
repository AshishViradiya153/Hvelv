"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { parseAsBoolean, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import {
  Archive,
  ArchiveRestore,
  Pin,
  PinOff,
  Tags,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { useListFilters } from "@/features/content";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { usePinnedGroups } from "@/features/datarooms/hooks/pins/usePinnedGroups";
import { useOrgIdentity } from "@/features/organization";
import { useGroups, type ViewerGroup } from "@/features/sharing";
import { useAssignTagsFlow } from "@/features/tags";
import { invalidateOrgGroups } from "@/lib/query/invalidation";
import { roomGroupUrl } from "@/lib/utils/routes/dataroomRoutes";

export type GroupRow = ViewerGroup;

export function useGroupsList({
  organizationSlug,
  dataRoomId,
  organizationId,
}: {
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
}) {
  const { t } = useLingui();
  const router = useRouter();
  const { can } = useOrgIdentity();
  const canManageGroups = can("admin");
  const readOnly = useRoomReadOnly();
  const [archivedParam, setArchivedParam] = useQueryState(
    "archived",
    parseAsBoolean.withOptions(NUQS_OPTIONS),
  );
  const isArchived = archivedParam === true;
  const setArchived = useCallback(
    (value: boolean) => {
      void setArchivedParam(value ? true : null);
    },
    [setArchivedParam],
  );
  const { groups, isPending, error, refetch } = useGroups({
    organizationSlug,
    organizationId,
    dataRoomId,
    isArchived,
  });
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);
  const { isPinned, togglePinGroup, updatePinnedGroupName, unpinGroup } =
    usePinnedGroups(organizationSlug, dataRoomId);

  const [isRenameOpen, setRenameOpen] = useState(false);
  const [groupToRename, setGroupToRename] = useState<GroupRow | null>(null);
  const [isArchiveOpen, setArchiveOpen] = useState(false);
  const [groupToArchive, setGroupToArchive] = useState<GroupRow | null>(null);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<GroupRow | null>(null);

  const tagOptions = assignTagsFlow.tagOptions;
  const filters = useListFilters(
    groups,
    tagOptions,
    "dataroom-groups-view-mode",
  );
  const { filtered, filterTagIdSet, handleTagFilterToggle } = filters;

  const aggregateCounts = useMemo(
    () =>
      groups.reduce(
        (acc, group) => {
          acc.members += group._count.memberships;
          acc.links += group._count.links;
          return acc;
        },
        { members: 0, links: 0 },
      ),
    [groups],
  );

  const getRowActionOptions = useCallback(
    (group: GroupRow): DropdownOption[] => {
      const pinned = isPinned(group.id);
      if (group.archivedAt) {
        if (readOnly || !canManageGroups) return [];
        return [
          {
            value: "unarchive",
            label: t`Unarchive group`,
            icon: <ArchiveRestore className="h-4 w-4" />,
          },
          {
            value: "delete",
            label: t`Delete permanently`,
            icon: <Trash2 className="h-4 w-4" />,
            itemVariant: "destructive",
          },
        ] satisfies DropdownOption[];
      }

      const actions: DropdownOption[] = [];

      if (!readOnly && canManageGroups) {
        actions.push({
          value: "rename",
          label: t`Edit name`,
          icon: <EditIcon className="h-4 w-4" />,
        });
        actions.push({
          value: "assign-tags",
          label: t`Assign tags`,
          icon: <Tags className="h-4 w-4" />,
        });
      }

      actions.push({
        value: pinned ? "unpin" : "pin",
        label: pinned ? t`Unpin from sidebar` : t`Pin to sidebar`,
        icon: pinned ? (
          <PinOff className="h-4 w-4" />
        ) : (
          <Pin className="h-4 w-4" />
        ),
      });

      if (!readOnly && canManageGroups) {
        actions.push({
          value: "archive",
          label: t`Archive group`,
          icon: <Archive className="h-4 w-4" />,
        });
      }

      return actions;
    },
    [canManageGroups, isPinned, readOnly, t],
  );

  const openGroup = useCallback(
    (groupId: string) => {
      router.push(roomGroupUrl(organizationSlug, dataRoomId, groupId));
    },
    [dataRoomId, organizationSlug, router],
  );

  const openAssignTagsDialog = useCallback(
    (group: GroupRow) => {
      const name = group.name;
      void assignTagsFlow.openSingle({
        contentType: "group",
        id: group.id,
        itemLabel: name,
        title: t`Tags - ${name}`,
        description: t`Choose which tags apply to this group.`,
      });
    },
    [assignTagsFlow, t],
  );

  const handleRowAction = useCallback(
    (group: GroupRow, action: string | null) => {
      if (!action) return;
      if (action === "rename") {
        setGroupToRename(group);
        setRenameOpen(true);
        return;
      }
      if (action === "assign-tags") {
        void openAssignTagsDialog(group);
        return;
      }
      if (action === "pin" || action === "unpin") {
        togglePinGroup({ id: group.id, name: group.name });
        return;
      }
      if (action === "archive" || action === "unarchive") {
        setGroupToArchive(group);
        setArchiveOpen(true);
        return;
      }
      if (action === "delete") {
        setGroupToDelete(group);
        setDeleteOpen(true);
      }
    },
    [openAssignTagsDialog, togglePinGroup],
  );

  const refresh = useCallback(() => {
    return invalidateOrgGroups(organizationSlug);
  }, [organizationSlug]);

  return {
    groups,
    isPending,
    error,
    refetch,
    refresh,
    ...filters,
    readOnly,
    canManageGroups,
    isArchived,
    setArchived,
    assignTagsFlow,
    tagOptions,
    isPinned,
    updatePinnedGroupName,
    unpinGroup,
    filtered,
    filterTagIdSet,
    handleTagFilterToggle,
    aggregateCounts,
    securityLevel: t`High`,
    getRowActionOptions,
    openGroup,
    handleRowAction,
    isArchiveOpen,
    setArchiveOpen,
    groupToArchive,
    setGroupToArchive,
    isRenameOpen,
    setRenameOpen,
    groupToRename,
    setGroupToRename,
    isDeleteOpen,
    setDeleteOpen,
    groupToDelete,
    setGroupToDelete,
  };
}
