"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Archive, ArchiveRestore } from "@hvelv/ui/components/icons";

import { ArchiveRoomDialog } from "@/features/datarooms/components/rooms/ArchiveRoomDialog";
import type { DataroomWire } from "@/features/datarooms/server/preview/serializeDataroom";
import { invalidateOrgRooms } from "@/lib/query/invalidation";

export function RoomArchiveBanner({
  dataroom,
  organizationSlug,
  canManage,
}: {
  dataroom: DataroomWire;
  organizationSlug: string;
  canManage: boolean;
}) {
  const { t } = useLingui();
  const [unisArchiveOpen, setUnisArchiveOpen] = useState(false);

  if (!dataroom.isArchived) return null;

  return (
    <>
      <div className="bg-warning/10 border-warning/30 text-foreground mx-4 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm">
        <div className="flex items-center gap-2">
          <Archive className="text-warning h-4 w-4 shrink-0" />
          <span>
            {t`This data room is archived. Viewer links are disabled and changes are read-only.`}
          </span>
        </div>
        {canManage ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            text={t`Unarchive`}
            icon={<ArchiveRestore className="h-4 w-4" />}
            onClick={() => setUnisArchiveOpen(true)}
          />
        ) : null}
      </div>
      <ArchiveRoomDialog
        isOpen={unisArchiveOpen}
        onClose={() => setUnisArchiveOpen(false)}
        roomId={dataroom.id}
        roomName={dataroom.name}
        organizationId={dataroom.organizationId}
        organizationSlug={organizationSlug}
        isArchived
        onSuccess={async () => {
          await invalidateOrgRooms(organizationSlug);
        }}
      />
    </>
  );
}
