"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { AlertCircle, RefreshCw } from "@hvelv/ui/components/icons";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { NEW_FILES_POLICY_ANCHOR_ID } from "@/features/datarooms";
import { PermissionRowSkeleton, useLinkPermissions } from "@/features/sharing";

import { DefaultPermissionsView } from "./DefaultPermissionsView";
import { DocumentRow } from "./DocumentRow";
import { FolderRow } from "./FolderRow";
import { useLinkPermissionActions } from "./useLinkPermissionActions";
import { useLinkPermissionsTree } from "./useLinkPermissionsTree";

interface LinkPermissionsSidebarProps {
  linkId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  onSaved?: (() => void) | undefined;
  onPendingChangesChange?: ((hasPendingChanges: boolean) => void) | undefined;
  initialFocusSection?: "newFiles" | undefined;
}

function ScrollToNewFiles({ active }: { active: boolean }) {
  const didRunRef = useRef(false);
  useLayoutEffect(() => {
    if (!active) {
      didRunRef.current = false;
      return;
    }
    if (didRunRef.current) return;
    const el = document.getElementById(NEW_FILES_POLICY_ANCHOR_ID);
    if (!el) return;
    didRunRef.current = true;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [active]);
  return null;
}

export function LinkPermissionsSidebar({
  linkId,
  dataRoomId,
  organizationSlug,
  organizationId,
  onSaved,
  onPendingChangesChange,
  initialFocusSection,
}: LinkPermissionsSidebarProps) {
  const { t } = useLingui();
  const { folders, documents, isPending, error, refetch } = useLinkPermissions({
    organizationSlug,
    organizationId,
    dataRoomId,
    linkId,
  });

  const tree = useLinkPermissionsTree({
    folders,
    documents,
    isPending,
    initialFocusSection,
    onPendingChangesChange,
  });

  const actions = useLinkPermissionActions({
    linkId,
    organizationId,
    organizationSlug,
    pendingChanges: tree.pendingChanges,
    setPendingChanges: tree.setPendingChanges,
    setTreeViewOverride: tree.setTreeViewOverride,
    onSaved,
    onPendingChangesChange,
    refetch: async () => {
      const result = await refetch();
      return result.data;
    },
  });

  const pendingChangeCount = tree.pendingChangeCount;

  return (
    <div className="w-full space-y-6">
      <div hidden={tree.showTreeView} aria-hidden={tree.showTreeView}>
        <ScrollToNewFiles
          active={
            initialFocusSection === "newFiles" &&
            !tree.showTreeView &&
            !isPending
          }
        />
        <DefaultPermissionsView
          linkId={linkId}
          organizationSlug={organizationSlug}
          onCustomizePermissions={() => tree.setTreeViewOverride("tree")}
        />
      </div>

      <div
        hidden={!tree.showTreeView}
        aria-hidden={!tree.showTreeView}
        onKeyDownCapture={
          tree.showTreeView
            ? (event: KeyboardEvent) => {
                if (event.key !== "Enter") return;
                if (!tree.hasPendingChanges || actions.isSaving) return;
                event.preventDefault();
                void actions.saveChanges();
              }
            : undefined
        }
        role="presentation"
        className="space-y-2"
      >
        <div className="flex items-center justify-between">
          <p className="text-foreground text-sm font-medium">
            {tree.hasPendingChanges
              ? t`Changes pending (${pendingChangeCount})`
              : t`No pending changes`}
          </p>
          <div className="flex items-center gap-2">
            {tree.hasDownloadPermissions && (
              <Button
                variant="outline"
                onClick={() => actions.setIsResetConfirmOpen(true)}
                disabled={actions.isResetting || actions.isSaving}
                loading={actions.isResetting}
                text={actions.isResetting ? t`Resetting` : t`Reset`}
                tooltip={t`Reset all permissions to view-only (default)`}
                size="sm"
              />
            )}
            <Button
              variant="outline"
              onClick={() => tree.setTreeViewOverride("default")}
              text={t`Back`}
              size="sm"
            />
            <Button
              onClick={actions.saveChanges}
              disabled={
                !tree.hasPendingChanges ||
                actions.isSaving ||
                actions.isResetting
              }
              loading={actions.isSaving}
              text={actions.isSaving ? t`Saving` : t`Save changes`}
              size="sm"
            />
          </div>
        </div>

        {error && tree.data === null ? (
          <div
            className="flex flex-col items-center gap-3 rounded-md border p-8 text-center"
            role="alert"
          >
            <AlertCircle className="text-destructive h-8 w-8" />
            <p className="text-foreground text-sm font-medium">
              {t`Couldn't load file permissions`}
            </p>
            <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
              {t`We couldn't load the folders and documents for this link. Check your connection and try again.`}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              icon={<RefreshCw className="h-4 w-4" />}
              text={t`Try again`}
            />
          </div>
        ) : (
          <div
            className="max-h-[100vh-175px] overflow-y-auto rounded-md border p-2"
            aria-busy={isPending || tree.data === null || undefined}
          >
            {isPending || tree.data === null ? (
              <div className="space-y-1">
                {Array.from({ length: 5 }).map((_, index) => (
                  <PermissionRowSkeleton key={index} index={index} />
                ))}
              </div>
            ) : tree.data.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-muted-foreground text-sm">
                  {t`No folders or documents found in this dataroom.`}
                </p>
              </div>
            ) : (
              <div>
                {tree.data.map((item) => {
                  const itemPath =
                    item.itemType === "folder"
                      ? `folder:${item.id}`
                      : item.parentId
                        ? `folder:${item.parentId}/doc:${item.id}`
                        : `root/doc:${item.id}`;
                  return item.itemType === "folder" ? (
                    <FolderRow
                      key={itemPath}
                      folder={item}
                      depth={0}
                      itemPath={itemPath}
                      expandedFolders={tree.expandedFolders}
                      onToggleFolder={tree.toggleFolder}
                      onUpdatePermissions={tree.updatePermissions}
                      disabled={actions.isSaving || actions.isResetting}
                    />
                  ) : (
                    <DocumentRow
                      key={itemPath}
                      doc={item}
                      depth={0}
                      itemPath={itemPath}
                      onUpdatePermissions={tree.updatePermissions}
                      disabled={actions.isSaving || actions.isResetting}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <DeleteDialog
        isOpen={actions.isResetConfirmOpen}
        onClose={() => actions.setIsResetConfirmOpen(false)}
        title={t`Delete custom permissions`}
        description={t`Remove all custom view and download permissions for this link and reset to view-only defaults. This action cannot be undone.`}
        confirmText={t`Type "delete" to confirm.`}
        confirmWord={t`delete`}
        confirmLabel={t`Delete permissions`}
        onConfirm={actions.confirmResetPermissions}
      />
    </div>
  );
}
