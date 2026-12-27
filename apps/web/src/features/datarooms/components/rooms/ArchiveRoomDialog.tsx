"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Archive, ArchiveRestore } from "@hvelv/ui/components/icons";

import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { archiveRoom, unarchiveRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";

interface ArchiveRoomDialogProps {
  isOpen: boolean;
  onClose: () => void;
  room?: Room | undefined;
  roomId?: string | undefined;
  roomName?: string | undefined;
  organizationId: string;
  organizationSlug: string;
  isArchived?: boolean | undefined;
  onSuccess?: (() => void) | undefined;
}

export function ArchiveRoomDialog({
  isOpen,
  onClose,
  room,
  roomId,
  roomName,
  organizationId,
  organizationSlug,
  isArchived = false,
  onSuccess,
}: ArchiveRoomDialogProps) {
  const { t } = useLingui();
  const [error, setError] = useState<string | null>(null);

  const resolvedId = roomId ?? room?.id;
  const resolvedName = roomName ?? room?.name;
  const isUnarchiving = isArchived;
  const archiveMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.rooms(
        organizationSlug,
        isUnarchiving ? "unarchive" : "archive",
      ),
      mutationFn: async (dataRoomId: string) => {
        const result = isUnarchiving
          ? await unarchiveRoom({ dataRoomId, organizationId })
          : await archiveRoom({
              dataRoomId,
              organizationId,
              isArchived: true,
            });
        if (!result.success) {
          throw new Error(result.error || t`Failed to update data room`);
        }
        return result;
      },
      invalidate: () => invalidateOrgRooms(organizationSlug),
    }),
  );
  const isSubmitting = archiveMutation.isPending;

  const handleSubmit = async () => {
    if (!resolvedId) return;

    setError(null);

    try {
      await archiveMutation.mutateAsync(resolvedId);

      toast.success(
        isUnarchiving
          ? t`Data room unarchived successfully`
          : t`Data room archived successfully`,
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Unknown error occurred`);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      setError(null);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isUnarchiving ? (
              <Trans>Unarchive data room</Trans>
            ) : (
              <Trans>Archive data room</Trans>
            )}
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {isUnarchiving ? (
              resolvedName ? (
                <Trans>
                  Restore &quot;{resolvedName}&quot; to the active list?
                </Trans>
              ) : (
                <Trans>Restore this data room to the active list?</Trans>
              )
            ) : resolvedName ? (
              <Trans>
                Archive &quot;{resolvedName}&quot;? Viewers will lose access.
              </Trans>
            ) : (
              <Trans>Archive this data room? Viewers will lose access.</Trans>
            )}
          </DialogDescription>
          {error ? (
            <p className="text-destructive mt-4 text-sm">{error}</p>
          ) : null}
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
            text={t`Cancel`}
          />
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            loading={isSubmitting}
            icon={
              isUnarchiving ? (
                <ArchiveRestore className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )
            }
            text={
              isSubmitting
                ? isUnarchiving
                  ? t`Unarchiving...`
                  : t`Archiving...`
                : isUnarchiving
                  ? t`Unarchive`
                  : t`Archive`
            }
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
