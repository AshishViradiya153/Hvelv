"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { ContextMenuContent } from "@hvelv/ui/components/contextMenu";
import { Eye } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { RowActionContextMenuItems } from "@/components/common/forms/RowActionContextMenuItems";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { getPreviewKind } from "@/features/documents/shared/delivery/documentPreview.ts";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";

import { buildRowActions } from "../../options/documentActions";
import { type DocumentsTableRow } from "./useDocumentsTable";
import { type DocumentsTableColumnsApi } from "./useDocumentsTableColumns";

interface DocumentRowActionsCellProps {
  document: DocumentsTableRow;
  api: DocumentsTableColumnsApi;
}

function useDocumentRowActionDispatch(
  document: DocumentsTableRow,
  api: DocumentsTableColumnsApi,
) {
  const { t } = useLingui();
  const openFolderId = useOpenFolderId();
  const { createSection } = api;
  const toastMissingPlacement = useCallback(() => {
    toast.error(t`Cannot place section: document placement is missing`);
  }, [t]);

  return useCallback(
    (action: string | null) => {
      if (!action) return;
      if (api.readOnly && action !== "download") return;
      switch (action) {
        case "restore":
          api.documentActions.handleSingleDocumentRestore(document);
          break;
        case "delete-permanent":
          api.documentActions.deleteDocumentPermanently(document);
          break;
        case "add-section-above": {
          const nodeId =
            "nodeId" in document && typeof document.nodeId === "string"
              ? document.nodeId
              : undefined;
          if (!nodeId) {
            toastMissingPlacement();
            break;
          }
          void createSection({
            parentId: openFolderId ?? null,
            beforeNodeId: nodeId,
          });
          break;
        }
        case "add-section-below": {
          const nodeId =
            "nodeId" in document && typeof document.nodeId === "string"
              ? document.nodeId
              : undefined;
          if (!nodeId) {
            toastMissingPlacement();
            break;
          }
          void createSection({
            parentId: openFolderId ?? null,
            afterNodeId: nodeId,
          });
          break;
        }
        case "rename":
          api.setRenameDocument({
            id: document.id,
            name: document.name,
            nodeId:
              "nodeId" in document && typeof document.nodeId === "string"
                ? document.nodeId
                : undefined,
          });
          break;
        case "move":
          void api.documentActions.handleMoveToFolder(document);
          break;
        case "move-to-space":
          api.documentActions.handleMoveAcrossSpaces(document);
          break;
        case "assign-tags":
          void api.handleDocAssignTags(document);
          break;
        case "create-link":
          api.onCreateLink?.(document);
          break;
        case "add-version":
          api.onAddVersion?.(document);
          break;
        case "download":
          api.documentActions.downloadDocument(document);
          break;
        case "hide-from-library":
          api.documentActions.handleSetLibraryVisible(document, false);
          break;
        case "show-in-library":
          api.documentActions.handleSetLibraryVisible(document, true);
          break;
        case "add-dataroom":
          api.documentActions.handleAddDocToRoom(document, "add");
          break;
        case "move-dataroom":
          api.documentActions.handleAddDocToRoom(document, "move");
          break;
        case "copy-to-other-dataroom":
          api.startRoomTransfer("copy", document);
          break;
        case "move-to-other-dataroom":
          api.startRoomTransfer("move", document);
          break;
        case "trash":
          api.documentActions.handleMoveToTrash(document);
          break;
        default:
          break;
      }
    },
    [api, createSection, document, openFolderId, toastMissingPlacement],
  );
}

function buildDocumentOptions(
  document: DocumentsTableRow,
  api: DocumentsTableColumnsApi,
) {
  const opts = buildRowActions({
    document,
    activeFilter: api.activeFilter,
    isDataroom: api.isDataroom,
    space: api.space,
    canPermanentDeleteInTrash: api.canPermanentDeleteInTrash,
    hasTrashRecovery: api.hasTrashRecovery,
    hasDatarooms: api.hasDatarooms,
    canCreateLink: Boolean(api.onCreateLink),
    canAddVersion: Boolean(api.onAddVersion),
    translate: api.translateMessage,
  });
  if (!api.readOnly) return opts;
  return opts.filter((o) => "value" in o && o.value === "download");
}

/** Right-click menu: identical options + dispatch to the `...` cell menu. */
export function DocumentRowContextMenuContent({
  document,
  api,
}: DocumentRowActionsCellProps) {
  const dispatch = useDocumentRowActionDispatch(document, api);
  return (
    <ContextMenuContent>
      <RowActionContextMenuItems
        options={buildDocumentOptions(document, api)}
        onAction={dispatch}
      />
    </ContextMenuContent>
  );
}

export function DocumentRowActionsCell({
  document,
  api,
}: DocumentRowActionsCellProps) {
  const { t } = useLingui();
  const dispatch = useDocumentRowActionDispatch(document, api);
  const previewKind = getPreviewKind(document);
  const previewTrashed = api.activeFilter === "deleted";
  const previewLabel = previewKind ? t`Preview` : null;
  return (
    <div className="flex items-center justify-center gap-0.5">
      {previewKind && previewLabel ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={previewLabel}
                className="h-8 w-8 shrink-0"
                onClick={(event) => {
                  event.stopPropagation();
                  api.setPreviewDoc({
                    id: document.id,
                    name: document.name,
                    kind: previewKind,
                    trashed: previewTrashed,
                  });
                }}
                icon={<Eye className="h-4 w-4" aria-hidden />}
              />
            </TooltipTrigger>
            <TooltipContent>{previewLabel}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : null}
      <RowActionsMenu
        options={buildDocumentOptions(document, api)}
        onAction={dispatch}
      />
    </div>
  );
}
