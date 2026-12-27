"use client";

import { useLingui } from "@lingui/react/macro";

import { ContextMenuContent } from "@hvelv/ui/components/contextMenu";
import {
  ArrowRightLeft,
  Eye,
  EyeOff,
  FolderInput,
  SendToBack,
  Tags,
  Trash2,
} from "@hvelv/ui/components/icons";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionContextMenuItems } from "@/components/common/forms/RowActionContextMenuItems";
import { SectionRowContextMenuContent } from "@/features/content/components/sections/SectionRowActionsCell";
import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import { requestSectionRename } from "@/features/content/shared/tables/params/sectionIntent";
import {
  libraryVisibleDocs,
  nextLibraryVisible,
} from "@/features/content/shared/tables/selection/contentSelection";
import {
  DocumentRowContextMenuContent,
  useDocumentsTable,
} from "@/features/documents";
import {
  FolderRowContextMenuContent,
  useFolderRowActions,
} from "@/features/folders";
import type { ContentFilter } from "@/lib/constants";

import { useContentBulkActions } from "./hooks/useContentBulkActions";
import {
  toDocumentItem,
  toFolderItem,
  type ContentTableRow,
} from "./hooks/useContentTableColumns";

type ContentRowContextMenuProps = {
  item: ContentNodeRow;
  activeFilter: ContentFilter;
  rowSelection: Record<string, boolean>;
  effectiveSelectedCount: number;
  selectedRowsForMenu: ContentTableRow[];
  roomReadOnly: boolean;
  isDataroom: boolean;
  isPersonal: boolean;
  dataroomId: string | undefined;
  documentsTable: Pick<
    ReturnType<typeof useDocumentsTable>,
    "canPermanentDeleteInTrash" | "hasTrashRecovery"
  >;
  bulk: ReturnType<typeof useContentBulkActions>;
  onAssignTags: (rows: ContentTableRow[]) => void;
  getSelectedRows: () => ContentTableRow[];
  columnsApi: Parameters<typeof DocumentRowContextMenuContent>[0]["api"];
  rowActions: ReturnType<typeof useFolderRowActions>;
};

export function ContentRowContextMenu({
  item,
  activeFilter,
  rowSelection,
  effectiveSelectedCount,
  selectedRowsForMenu,
  roomReadOnly,
  isDataroom,
  isPersonal,
  dataroomId,
  documentsTable,
  bulk,
  onAssignTags,
  getSelectedRows,
  columnsApi,
  rowActions,
}: ContentRowContextMenuProps) {
  const { t } = useLingui();

  // Right-click inside a multi-selection acts on the whole selection.
  if (
    !roomReadOnly &&
    rowSelection[item.nodeId] &&
    effectiveSelectedCount > 1
  ) {
    const rows = selectedRowsForMenu;
    const hasDocsOrFolders = rows.some(
      (row) => row.kind === "document" || row.kind === "folder",
    );
    const hasSections = rows.some((row) => row.kind === "section");
    const onlySections = hasSections && !hasDocsOrFolders;
    const eligible = libraryVisibleDocs(rows, !!isDataroom);
    const hideFromLibrary =
      eligible.length > 0 && !nextLibraryVisible(eligible);
    const options: DropdownOption[] = [];
    if (activeFilter === "deleted") {
      if (!onlySections) {
        options.push({
          value: "restore",
          label: t`Restore`,
          icon: <SendToBack className="h-4 w-4" />,
        });
      }
      if (documentsTable.canPermanentDeleteInTrash) {
        options.push({
          value: "delete-permanent",
          label: t`Delete permanently`,
          icon: <Trash2 className="h-4 w-4" />,
          itemVariant: "destructive",
        });
      }
    } else if (onlySections) {
      options.push({
        value: "move",
        label: t`Move to folder`,
        icon: <FolderInput className="h-4 w-4" />,
      });
      if (documentsTable.canPermanentDeleteInTrash) {
        options.push({
          value: "delete-permanent",
          label: t`Delete permanently`,
          icon: <Trash2 className="h-4 w-4" />,
          itemVariant: "destructive",
        });
      }
    } else {
      options.push({
        value: "move",
        label: t`Move to folder`,
        icon: <FolderInput className="h-4 w-4" />,
      });
      if (!isDataroom) {
        options.push({
          value: "move-across-spaces",
          label: isPersonal
            ? t`Move to All Documents`
            : t`Move to Personal Documents`,
          icon: <ArrowRightLeft className="h-4 w-4" />,
        });
      }
      options.push({
        value: "tags",
        label: t`Assign tags`,
        icon: <Tags className="h-4 w-4" />,
      });
      if (eligible.length > 0) {
        options.push({
          value: "library-visible",
          label: hideFromLibrary
            ? t`Hide from All Documents`
            : t`Show in All Documents`,
          icon: hideFromLibrary ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          ),
        });
      }
      options.push({
        value: "trash",
        label: t`Move to trash`,
        icon: <Trash2 className="h-4 w-4" />,
        itemVariant: "destructive",
      });
      if (
        (!documentsTable.hasTrashRecovery &&
          documentsTable.canPermanentDeleteInTrash) ||
        (hasSections && documentsTable.canPermanentDeleteInTrash)
      ) {
        options.push({
          value: "delete-permanent",
          label: t`Delete permanently`,
          icon: <Trash2 className="h-4 w-4" />,
          itemVariant: "destructive",
        });
      }
    }
    return (
      <ContextMenuContent>
        <div className="px-2 py-1.5 text-sm font-medium">
          {t`${effectiveSelectedCount} selected`}
        </div>
        <RowActionContextMenuItems
          options={options}
          onAction={(value) => {
            const selected = getSelectedRows();
            switch (value) {
              case "restore":
                bulk.beginBulkRestore(selected);
                break;
              case "delete-permanent":
                bulk.beginBulkPermanentDelete(selected);
                break;
              case "move":
                void bulk.beginBulkMoveToFolder(selected);
                break;
              case "move-across-spaces":
                bulk.beginBulkMoveAcrossSpaces(selected);
                break;
              case "tags":
                onAssignTags(selected);
                break;
              case "library-visible":
                bulk.beginBulkSetLibraryVisible(selected);
                break;
              case "trash":
                bulk.beginBulkTrash(selected);
                break;
              default:
                break;
            }
          }}
        />
      </ContextMenuContent>
    );
  }
  if (item.kind === "section") {
    return (
      <SectionRowContextMenuContent
        section={item}
        dataRoomId={dataroomId}
        activeFilter={activeFilter}
        rowActions={rowActions}
        onStartRename={(sectionId) => requestSectionRename(sectionId)}
      />
    );
  }
  if (item.kind === "folder") {
    return (
      <FolderRowContextMenuContent
        folder={toFolderItem(item, !!isDataroom)}
        rowActions={rowActions}
      />
    );
  }
  return (
    <DocumentRowContextMenuContent
      document={toDocumentItem(item, !!isDataroom)}
      api={columnsApi}
    />
  );
}
