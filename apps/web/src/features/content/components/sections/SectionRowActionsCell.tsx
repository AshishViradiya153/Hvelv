"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { ContextMenuContent } from "@hvelv/ui/components/contextMenu";

import { RowActionContextMenuItems } from "@/components/common/forms/RowActionContextMenuItems";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { type ContentNodeSectionRow } from "@/features/content/server/queries/shared/contentNodes";
import { useFolderRowActions, type TrMsg } from "@/features/folders";
import { type ContentFilter } from "@/lib/constants";

import {
  buildSectionRowActions,
  type SectionRowAction,
} from "./sectionActions";

interface SectionRowActionsCellProps {
  section: ContentNodeSectionRow;
  dataRoomId?: string | undefined;
  activeFilter: ContentFilter;
  rowActions: ReturnType<typeof useFolderRowActions>;
  onStartRename: (sectionId: string) => void;
}

/** Folder-shaped target for shared row handlers. */
function asFolderTarget(section: ContentNodeSectionRow, dataRoomId?: string) {
  if (dataRoomId) {
    return {
      id: section.nodeId,
      name: section.name,
      parentId: section.parentId,
      position: section.position,
      indexNumber: section.indexNumber,
      createdAt: section.createdAt,
      deletedAt: section.deletedAt,
      owner: section.owner,
      uploadedByViewer: section.uploadedByViewer,
      subtreeCounts: { documents: 0, folders: 0 },
      tagIds: section.tagIds,
    };
  }
  return {
    id: section.nodeId,
    name: section.name,
    createdAt: section.createdAt,
    deletedAt: section.deletedAt,
    owner: section.owner,
    uploadedByViewer: section.uploadedByViewer,
    subtreeCounts: { documents: 0, folders: 0 },
    tagIds: section.tagIds,
  };
}

function useSectionRowOptions({
  section,
  activeFilter,
  rowActions,
}: SectionRowActionsCellProps) {
  const { i18n } = useLingui();
  const translate = useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );
  return useMemo(() => {
    const opts = buildSectionRowActions({
      sectionId: section.nodeId,
      activeFilter,
      canPermanentDeleteInTrash: rowActions.canPermanentDeleteInTrash,
      translate,
    });
    if (rowActions.readOnly) {
      // Every section action mutates; archived rooms show none of them.
      return [];
    }
    if (rowActions.docCapDataReady) return opts;
    // Mirror the folder row: upload stays visible but inert while the
    // capacity gate loads, instead of silently doing nothing on click.
    return opts.map((o) =>
      "value" in o && o.value === "upload-in-section"
        ? { ...o, disabled: true }
        : o,
    );
  }, [
    activeFilter,
    rowActions.canPermanentDeleteInTrash,
    rowActions.readOnly,
    rowActions.docCapDataReady,
    section.nodeId,
    translate,
  ]);
}

function useSectionRowDispatch({
  section,
  dataRoomId,
  rowActions,
  onStartRename,
}: SectionRowActionsCellProps) {
  const target = useMemo(
    () => asFolderTarget(section, dataRoomId),
    [dataRoomId, section],
  );
  const { handleFolderAction, handleSectionDestroy, readOnly } = rowActions;

  return useCallback(
    (action: string | null) => {
      if (!action || readOnly) return;
      const value = action as SectionRowAction;
      switch (value) {
        case "rename":
          onStartRename(section.nodeId);
          break;
        case "upload-in-section":
        case "create-folder-in-section":
        case "add-section-above":
        case "add-section-below":
          handleFolderAction(value, target);
          break;
        case "delete-permanent":
          handleSectionDestroy(target);
          break;
        case "delete-permanent-disabled":
        default:
          break;
      }
    },
    [
      handleFolderAction,
      handleSectionDestroy,
      onStartRename,
      readOnly,
      section.nodeId,
      target,
    ],
  );
}

/** Right-click menu: identical options + dispatch to the `...` cell menu. */
export function SectionRowContextMenuContent(
  props: SectionRowActionsCellProps,
) {
  const options = useSectionRowOptions(props);
  const dispatch = useSectionRowDispatch(props);
  return (
    <ContextMenuContent>
      <RowActionContextMenuItems options={options} onAction={dispatch} />
    </ContextMenuContent>
  );
}

export function SectionRowActionsCell(props: SectionRowActionsCellProps) {
  const options = useSectionRowOptions(props);
  const onValueChange = useSectionRowDispatch(props);

  return (
    <div
      className="flex justify-center"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <RowActionsMenu options={options} onAction={onValueChange} />
    </div>
  );
}
