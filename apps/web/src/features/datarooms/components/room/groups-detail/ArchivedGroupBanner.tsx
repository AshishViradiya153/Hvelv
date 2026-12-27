"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ArchiveRestore, Trash2 } from "@hvelv/ui/components/icons";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { ArchiveGroupDialog } from "@/features/datarooms/components/room/GroupsList/ArchiveGroupDialog";
import { usePinnedGroups } from "@/features/datarooms/hooks/pins/usePinnedGroups";
import { useGroupActions } from "@/features/sharing";
import { groupsListUrl } from "@/lib/utils";

interface ArchivedGroupBannerProps {
  groupId: string;
  groupName: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  canManage: boolean;
}

export function ArchivedGroupBanner({
  groupId,
  groupName,
  dataRoomId,
  organizationSlug,
  organizationId,
  canManage,
}: ArchivedGroupBannerProps) {
  const { t } = useLingui();
  const router = useRouter();
  const { unarchive, remove } = useGroupActions({
    organizationSlug,
    organizationId,
  });
  const { unpinGroup } = usePinnedGroups(organizationSlug, dataRoomId);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isUnarchiveOpen, setIsUnarchiveOpen] = useState(false);

  const handleUnarchive = async () => {
    const result = await unarchive(groupId);
    if (result.success) unpinGroup(groupId);
    return result;
  };

  const handleDelete = async () => {
    const result = await remove(groupId);
    if (!result.success) return result;
    unpinGroup(groupId);
    router.push(`${groupsListUrl(organizationSlug, dataRoomId)}?archived=true`);
    return result;
  };

  return (
    <>
      <div
        role="status"
        className="border-warning/30 bg-warning/10 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
      >
        <div className="min-w-0">
          <p className="text-foreground text-sm font-medium">
            <Trans>This group is archived</Trans>
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            <Trans>
              Viewers no longer gain access through this group. Restore it to
              resume access, or delete it permanently.
            </Trans>
          </p>
        </div>
        {canManage ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsUnarchiveOpen(true)}
              icon={<ArchiveRestore className="h-4 w-4" />}
              text={t`Unarchive`}
            />
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setIsDeleteOpen(true)}
              icon={<Trash2 className="h-4 w-4" />}
              text={t`Delete permanently`}
            />
          </div>
        ) : null}
      </div>

      <ArchiveGroupDialog
        isOpen={isUnarchiveOpen}
        onClose={() => setIsUnarchiveOpen(false)}
        isArchived
        description={t`Restore "${groupName}" to the active groups list? Viewers will regain access through links using this group.`}
        onConfirm={handleUnarchive}
      />

      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDelete}
        title={t`Delete group permanently`}
        description={t`This will permanently delete "${groupName}", its members, its permissions, and every link assigned to it. This cannot be undone.`}
        confirmText={t`This cannot be undone.`}
        confirmWord={groupName}
        confirmLabel={t`Delete permanently`}
        deletingLabel={t`Deleting`}
      />
    </>
  );
}
