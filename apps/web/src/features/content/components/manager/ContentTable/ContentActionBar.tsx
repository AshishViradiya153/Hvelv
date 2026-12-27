"use client";

import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import {
  ArrowRightLeft,
  Copy,
  Database,
  Eye,
  EyeOff,
  FolderInput,
  FolderPlus,
  SendToBack,
  Tags,
  Trash2,
} from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import type { Table } from "@hvelv/ui/types/dataTable";

import { lockIcon, upgradePlanMsg } from "@/features/billing";
import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import {
  libraryVisibleDocs,
  nextLibraryVisible,
} from "@/features/content/shared/tables/selection/contentSelection.ts";
import type { ContentFilter } from "@/lib/constants";

interface ContentActionBarProps {
  table: Table<ContentNodeRow>;
  activeFilter: ContentFilter;
  flags: {
    isPersonal: boolean;
    isDataroom: boolean;
    readOnly?: boolean | undefined;
    hasTrashRecovery: boolean;
    canPermanentDeleteInTrash: boolean;
    hasDatarooms: boolean;
  };
  getSelectedRows: () => ContentNodeRow[];
  onTrash: (rows: ContentNodeRow[]) => void;
  onRestore: (rows: ContentNodeRow[]) => void;
  onPermanentDelete: (rows: ContentNodeRow[]) => void;
  onMoveToFolder: (rows: ContentNodeRow[]) => void;
  onMoveAcrossSpaces: (rows: ContentNodeRow[]) => void;
  onSetLibraryVisible: (rows: ContentNodeRow[]) => void;
  /** True cross-page selection count; overrides the page-local count. */
  selectedCount?: number | undefined;
  onClearSelection?: (() => void) | undefined;
  onAddToRoom: (mode: "add" | "move", rows: ContentNodeRow[]) => void;
  onTransfer: (mode: "copy" | "move", rows: ContentNodeRow[]) => void;
  onAssignTags: (rows: ContentNodeRow[]) => void;
  onCreateDataroom: (row: ContentNodeRow) => void;
}

export function ContentActionBar({
  table,
  activeFilter,
  flags,
  getSelectedRows,
  onTrash,
  onRestore,
  onPermanentDelete,
  onMoveToFolder,
  onMoveAcrossSpaces,
  onSetLibraryVisible,
  selectedCount,
  onClearSelection,
  onAddToRoom,
  onTransfer,
  onAssignTags,
  onCreateDataroom,
}: ContentActionBarProps) {
  const { t } = useLingui();
  const trashPlan = t(upgradePlanMsg("trashRecovery"));
  const dataroomsPlan = t(upgradePlanMsg("datarooms"));
  const {
    isPersonal,
    isDataroom,
    readOnly = false,
    hasTrashRecovery,
    canPermanentDeleteInTrash,
    hasDatarooms,
  } = flags;

  const selected = getSelectedRows();
  const hasDocsOrFolders = selected.some(
    (r) => r.kind === "document" || r.kind === "folder",
  );
  const hasSections = selected.some((r) => r.kind === "section");
  const onlySections = hasSections && !hasDocsOrFolders;
  const eligibleVisibilityDocs = libraryVisibleDocs(selected, isDataroom);
  const hideFromLibrary =
    eligibleVisibilityDocs.length > 0 &&
    !nextLibraryVisible(eligibleVisibilityDocs);
  const visibilityAction =
    eligibleVisibilityDocs.length > 0 ? (
      <TableActionBarAction
        variant="outline"
        size="icon"
        tooltip={
          hideFromLibrary
            ? t`Hide from All Documents`
            : t`Show in All Documents`
        }
        onClick={() => onSetLibraryVisible(getSelectedRows())}
        icon={
          hideFromLibrary ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )
        }
      />
    ) : null;

  if (readOnly) {
    return (
      <TableActionBar
        table={table}
        visible={(selectedCount ?? 0) > 0 || undefined}
        onClearSelection={onClearSelection}
      >
        <TableActionBarSelection
          table={table}
          count={selectedCount}
          onClear={onClearSelection}
        />
      </TableActionBar>
    );
  }

  return (
    <TableActionBar
      table={table}
      visible={(selectedCount ?? 0) > 0 || undefined}
      onClearSelection={onClearSelection}
    >
      <TableActionBarSelection
        table={table}
        count={selectedCount}
        onClear={onClearSelection}
      />
      {activeFilter === "deleted" ? (
        <>
          {!onlySections ? (
            <TableActionBarAction
              variant="outline"
              size="icon"
              tooltip={
                hasTrashRecovery
                  ? t`Restore`
                  : t`Upgrade to ${trashPlan} to restore items from trash`
              }
              onClick={() => onRestore(getSelectedRows())}
              icon={<SendToBack className="h-4 w-4" />}
            />
          ) : null}
          {canPermanentDeleteInTrash && (
            <TableActionBarAction
              variant="outline-destructive"
              size="icon"
              tooltip={t`Delete permanently`}
              onClick={() => onPermanentDelete(getSelectedRows())}
              icon={<Trash2 className="h-4 w-4" />}
            />
          )}
        </>
      ) : onlySections ? (
        <>
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Move to folder`}
            onClick={() => void onMoveToFolder(getSelectedRows())}
            icon={<FolderInput className="h-4 w-4" />}
          />
          {canPermanentDeleteInTrash ? (
            <TableActionBarAction
              variant="outline-destructive"
              size="icon"
              tooltip={t`Delete permanently`}
              onClick={() => onPermanentDelete(getSelectedRows())}
              icon={<Trash2 className="h-4 w-4" />}
            />
          ) : null}
        </>
      ) : isDataroom ? (
        <>
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Move to folder`}
            onClick={() => void onMoveToFolder(getSelectedRows())}
            icon={<FolderInput className="h-4 w-4" />}
          />
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={
              hasDatarooms
                ? t`Add to another dataroom`
                : t`Upgrade to ${dataroomsPlan} to use datarooms.`
            }
            onClick={() => onTransfer("copy", getSelectedRows())}
            icon={lockIcon(!hasDatarooms, <Copy className="h-4 w-4" />)}
          />
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={
              hasDatarooms
                ? t`Move to another dataroom`
                : t`Upgrade to ${dataroomsPlan} to use datarooms.`
            }
            onClick={() => onTransfer("move", getSelectedRows())}
            icon={lockIcon(
              !hasDatarooms,
              <ArrowRightLeft className="h-4 w-4" />,
            )}
          />
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Assign tags`}
            onClick={() => onAssignTags(getSelectedRows())}
            icon={<Tags className="h-4 w-4" />}
          />
          {visibilityAction}
          <TableActionBarAction
            variant={hasTrashRecovery ? "outline-destructive" : "outline"}
            size="icon"
            tooltip={
              hasTrashRecovery
                ? t`Move to trash`
                : t`Upgrade to ${trashPlan} to restore items from trash.`
            }
            onClick={() => onTrash(getSelectedRows())}
            shortcut={
              <KbdGroup>
                <Kbd>Del</Kbd>
              </KbdGroup>
            }
            icon={lockIcon(!hasTrashRecovery, <Trash2 className="h-4 w-4" />)}
          />
          {(!hasTrashRecovery && canPermanentDeleteInTrash) ||
          (hasSections && canPermanentDeleteInTrash) ? (
            <TableActionBarAction
              variant="outline-destructive"
              size="icon"
              tooltip={t`Delete permanently`}
              onClick={() => onPermanentDelete(getSelectedRows())}
              icon={<Trash2 className="h-4 w-4" />}
            />
          ) : null}
        </>
      ) : (
        <>
          {!isPersonal ? (
            <>
              <TableActionBarAction
                variant="outline"
                size="icon"
                tooltip={
                  hasDatarooms
                    ? t`Add to dataroom`
                    : t`Upgrade to ${dataroomsPlan} to use datarooms.`
                }
                onClick={() => onAddToRoom("add", getSelectedRows())}
                icon={lockIcon(!hasDatarooms, <Database className="h-4 w-4" />)}
              />
              <TableActionBarAction
                variant="outline"
                size="icon"
                tooltip={
                  hasDatarooms
                    ? t`Move to dataroom`
                    : t`Upgrade to ${dataroomsPlan} to use datarooms.`
                }
                onClick={() => onAddToRoom("move", getSelectedRows())}
                icon={lockIcon(
                  !hasDatarooms,
                  <ArrowRightLeft className="h-4 w-4" />,
                )}
              />
            </>
          ) : null}
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={
              hasDatarooms
                ? t`Create dataroom from folder`
                : t`Upgrade to ${dataroomsPlan} to use datarooms.`
            }
            onClick={() => {
              const selected = getSelectedRows();
              const [onlySelected] = selected;
              if (selected.length === 1 && onlySelected?.kind === "folder") {
                onCreateDataroom(onlySelected);
              } else {
                toast.error(
                  t`Please select exactly one folder to create a dataroom from`,
                );
              }
            }}
            disabled={selected.length !== 1}
            icon={lockIcon(!hasDatarooms, <FolderPlus className="h-4 w-4" />)}
          />
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Move to folder`}
            onClick={() => void onMoveToFolder(getSelectedRows())}
            icon={<FolderInput className="h-4 w-4" />}
          />
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={
              isPersonal
                ? t`Move to All Documents`
                : t`Move to Personal Documents`
            }
            onClick={() => onMoveAcrossSpaces(getSelectedRows())}
            icon={<ArrowRightLeft className="h-4 w-4" />}
          />
          {visibilityAction}
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Assign tags`}
            onClick={() => onAssignTags(getSelectedRows())}
            icon={<Tags className="h-4 w-4" />}
          />
          <TableActionBarAction
            variant={hasTrashRecovery ? "outline-destructive" : "outline"}
            size="icon"
            tooltip={
              hasTrashRecovery
                ? t`Move to trash`
                : t`Upgrade to ${trashPlan} to restore items from trash.`
            }
            onClick={() => onTrash(getSelectedRows())}
            shortcut={
              <KbdGroup>
                <Kbd>Del</Kbd>
              </KbdGroup>
            }
            icon={lockIcon(!hasTrashRecovery, <Trash2 className="h-4 w-4" />)}
          />
          {(!hasTrashRecovery && canPermanentDeleteInTrash) ||
          (hasSections && canPermanentDeleteInTrash) ? (
            <TableActionBarAction
              variant="outline-destructive"
              size="icon"
              tooltip={t`Delete permanently`}
              onClick={() => onPermanentDelete(getSelectedRows())}
              icon={<Trash2 className="h-4 w-4" />}
            />
          ) : null}
        </>
      )}
    </TableActionBar>
  );
}
