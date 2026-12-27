"use client";

import { useState } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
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
import { AlertTriangle, Archive } from "@hvelv/ui/components/icons";

import type { Viewer } from "@/features/content/server";
import { archiveViewer } from "@/lib/actions/viewer";

interface ArchiveDialogProps {
  isOpen: boolean;
  onClose: () => void;
  viewer?: Pick<Viewer, "id" | "email" | "lastViewerName"> | undefined;
  viewerId?: string | undefined;
  viewerIds?: string[] | undefined;
  organizationSlug?: string | undefined;
  organizationId: string;
  isArchived?: boolean | undefined;
  onSuccess?: (() => void) | undefined;
}

export function ArchiveDialog({
  isOpen,
  onClose,
  viewer,
  viewerId,
  viewerIds,
  organizationId,
  isArchived = false,
  onSuccess,
}: ArchiveDialogProps) {
  const { t } = useLingui();
  const [isArchiving, setIsArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBulk = !!viewerIds && viewerIds.length > 0;
  const count = isBulk ? viewerIds.length : 1;
  const isUnarchiving = isArchived;

  const handleArchive = async () => {
    setIsArchiving(true);
    setError(null);

    try {
      const result = await archiveViewer({
        organizationId,
        viewerId: viewerId || viewer?.id,
        viewerIds,
      });

      if (!result.success) {
        setError(result.error || t`Failed to archive contact(s)`);
        return;
      }

      toast.success(
        isBulk
          ? isUnarchiving
            ? t`${count} contacts unarchived successfully`
            : t`${count} contacts archived successfully`
          : isUnarchiving
            ? t`Contact unarchived successfully`
            : t`Contact archived successfully`,
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Unknown error occurred`);
    } finally {
      setIsArchiving(false);
    }
  };

  const handleClose = () => {
    if (!isArchiving) {
      setError(null);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="bg-warning/10 flex h-10 w-10 items-center justify-center rounded-full">
              <AlertTriangle className="text-warning h-5 w-5" />
            </div>
            <DialogTitle>
              {isBulk ? (
                isUnarchiving ? (
                  <Trans>Unarchive Contacts</Trans>
                ) : (
                  <Trans>Archive Contacts</Trans>
                )
              ) : isUnarchiving ? (
                <Trans>Unarchive Contact</Trans>
              ) : (
                <Trans>Archive Contact</Trans>
              )}
            </DialogTitle>
          </div>
          <DialogDescription className="mt-1 text-base font-normal">
            {isBulk ? (
              isUnarchiving ? (
                <Trans>
                  Are you sure you want to unarchive{" "}
                  <Plural value={count} one="# contact" other="# contacts" />?
                </Trans>
              ) : (
                <Trans>
                  Are you sure you want to archive{" "}
                  <Plural value={count} one="# contact" other="# contacts" />?
                </Trans>
              )
            ) : isUnarchiving ? (
              <Trans>Are you sure you want to unarchive this contact?</Trans>
            ) : (
              <Trans>Are you sure you want to archive this contact?</Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-4">
          {!isBulk && viewer && (
            <div className="bg-muted border-border rounded-lg border p-2">
              <div className="flex items-center gap-3">
                <div className="bg-background flex h-10 w-10 items-center justify-center rounded-full">
                  <span className="text-foreground text-sm font-medium">
                    {viewer.email.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1">
                  <p className="text-foreground font-medium">
                    {viewer.lastViewerName || viewer.email.split("@")[0]}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {viewer.email}
                  </p>
                </div>
              </div>
            </div>
          )}
          {isBulk && (
            <div className="bg-muted border-border rounded-lg border p-2">
              <p className="text-foreground font-medium">
                <Plural
                  value={count}
                  one="# contact selected"
                  other="# contacts selected"
                />
              </p>
            </div>
          )}
          <DialogDescription className="text-muted-foreground">
            {isUnarchiving ? (
              isBulk ? (
                <Trans>
                  By unarchiving these contacts, they will be restored to your
                  contact list and search.
                </Trans>
              ) : (
                <Trans>
                  By unarchiving this contact, it will be restored to your
                  contact list and search.
                </Trans>
              )
            ) : isBulk ? (
              <Trans>
                By archiving these contacts, they will be removed from your
                contact list and search.
              </Trans>
            ) : (
              <Trans>
                By archiving this contact, it will be removed from your contact
                list and search.
              </Trans>
            )}
          </DialogDescription>
          {error && (
            <div className="bg-destructive/10 border-destructive/20 rounded-lg border p-3">
              <p className="text-destructive text-sm">{error}</p>
            </div>
          )}
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isArchiving}
            text={t`Cancel`}
          />
          <Button
            type="button"
            onClick={handleArchive}
            disabled={isArchiving}
            loading={isArchiving}
            icon={<Archive className="h-4 w-4" />}
            text={
              isArchiving
                ? isUnarchiving
                  ? t`Unarchiving...`
                  : t`Archiving...`
                : isBulk
                  ? isUnarchiving
                    ? t`Unarchive ${count} Contacts`
                    : t`Archive ${count} Contacts`
                  : isUnarchiving
                    ? t`Unarchive Contact`
                    : t`Archive Contact`
            }
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
