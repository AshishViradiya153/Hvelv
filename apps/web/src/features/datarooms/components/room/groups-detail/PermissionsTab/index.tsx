"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Shield } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { PermissionRowSkeleton } from "@/features/sharing";

import { DocumentPermissionRow, FolderPermissionRow } from "./PermissionRows";
import type { FileOrFolder } from "./types";
import { usePermissionsTree } from "./usePermissionsTree";

interface PermissionsTabProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}

export function PermissionsTab({
  groupId,
  organizationSlug,
  organizationId,
  readOnly = false,
}: PermissionsTabProps) {
  const { t } = useLingui();

  const {
    data,
    isPending,
    expandedFolders,
    pendingChanges,
    toggleFolder,
    updatePermissions,
  } = usePermissionsTree({
    groupId,
    organizationSlug,
    organizationId,
    readOnly,
  });

  const renderChild = (
    item: FileOrFolder,
    depth: number,
    parentPath: string,
  ) => {
    const key =
      item.itemType === "folder"
        ? parentPath
          ? `${parentPath}/folder:${item.id}`
          : `folder:${item.id}`
        : parentPath
          ? `${parentPath}/doc:${item.id}`
          : item.parentId
            ? `folder:${item.parentId}/doc:${item.id}`
            : `root/doc:${item.id}`;

    return item.itemType === "folder" ? (
      <FolderPermissionRow
        key={key}
        folder={item}
        depth={depth}
        parentPath={parentPath}
        expandedFolders={expandedFolders}
        readOnly={readOnly}
        onToggleFolder={toggleFolder}
        onUpdatePermissions={updatePermissions}
        renderChild={renderChild}
      />
    ) : (
      <DocumentPermissionRow
        key={key}
        doc={item}
        depth={depth}
        readOnly={readOnly}
        onUpdatePermissions={updatePermissions}
      />
    );
  };

  const header = (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h3 className="text-foreground text-base font-medium">
          {t`Folder and Document Permissions`}
        </h3>
        <p className="text-muted-foreground mt-1 text-sm">
          {t`Set view and download permissions for folders and documents in this group. Changes are saved automatically. Default view is enabled for all folders and documents.`}
        </p>
      </div>
      {Object.keys(pendingChanges).length > 0 && (
        <div className="border-warning/40 bg-warning/10 rounded-lg border px-3 py-2">
          <p className="text-foreground text-xs">{t`Saving changes...`}</p>
        </div>
      )}
    </div>
  );

  const isLoading = isPending || data === null;

  return (
    <div className="space-y-6">
      {header}

      {!isLoading && data.length === 0 ? (
        <EmptyStateCard
          icon={Shield}
          title={<Trans>No permissions yet</Trans>}
          description={
            <Trans>
              Add folders or documents to this dataroom to manage view and
              download permissions for this group.
            </Trans>
          }
        />
      ) : (
        <div
          className="max-h-[600px] overflow-y-auto rounded-md border p-2"
          aria-busy={isLoading || undefined}
        >
          {isLoading ? (
            <div className="space-y-1">
              {Array.from({ length: 5 }).map((_, index) => (
                <PermissionRowSkeleton key={index} index={index} />
              ))}
            </div>
          ) : (
            <div>{data.map((item) => renderChild(item, 0, ""))}</div>
          )}
        </div>
      )}
    </div>
  );
}
