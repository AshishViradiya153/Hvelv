"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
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
import { Database } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import { PowerIcon, useRoomCapGate } from "@/features/billing";
import { createRoomFromFolder } from "@/lib/actions/room";
import {
  invalidateOrgContent,
  invalidateOrgRooms,
} from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";
import { roomUrlBySlug } from "@/lib/utils";

interface CreateRoomFromFolderProps {
  isOpen: boolean;
  onClose: () => void;
  folderId: string;
  folderName: string;
  organizationId: string;
  space?: "library" | "personal" | undefined;
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
}

export function CreateRoomFromFolder({
  isOpen,
  onClose,
  folderId,
  folderName,
  organizationId,
  space = "library",
  organizationSlug,
  onSuccess,
}: CreateRoomFromFolderProps) {
  const { t } = useLingui();
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const createKeyRef = useRef<string | null>(null);
  const createSignatureRef = useRef<string | null>(null);
  const router = useRouter();
  const { guard, dataReady, atCapacity, LimitDialog } = useRoomCapGate({
    organizationSlug,
  });

  const defaultName = t`${folderName} Dataroom`;
  const dataroomName = nameOverride ?? (isOpen ? defaultName : "");

  const handleClose = () => {
    if (submittingRef.current) return;
    setNameOverride(null);
    setError(null);
    onClose();
  };

  const handleSubmit = async () => {
    guard(() => {
      submittingRef.current = true;
      void (async () => {
        setError(null);
        setIsSubmitting(true);

        try {
          if (!dataroomName.trim()) {
            setError(t`Dataroom name is required`);
            return;
          }

          const signature = JSON.stringify([
            folderId,
            dataroomName.trim(),
            organizationId,
            space,
          ]);
          if (createSignatureRef.current !== signature) {
            createSignatureRef.current = signature;
            createKeyRef.current = createActionKey();
          }
          const result = await createRoomFromFolder({
            folderId,
            dataroomName: dataroomName.trim(),
            organizationId,
            space,
            idempotencyKey: createKeyRef.current ?? undefined,
          });

          if (!result.success) {
            setError(result.error || t`Failed to create dataroom`);
            setIsSubmitting(false);
            return;
          }

          const foldersAdded = result.data.foldersAdded || 0;
          const documentsAdded = result.data.documentsAdded || 0;

          toast.success(t`Dataroom created successfully`, {
            description: t`${foldersAdded} folders and ${documentsAdded} documents added`,
          });

          await Promise.all([
            invalidateOrgRooms(organizationSlug),
            invalidateOrgContent(organizationSlug),
          ]);

          onSuccess?.();

          if (result.data.dataroomId) {
            router.push(
              roomUrlBySlug(organizationSlug, result.data.dataroomId),
            );
          }

          handleClose();
          // Cleared only after side effects: a throw above keeps the key
          // so a retry replays the stored outcome instead of duplicating.
          createKeyRef.current = null;
          createSignatureRef.current = null;
        } catch (err) {
          const errorMessage =
            err instanceof Error ? err.message : t`Failed to create dataroom`;
          setError(errorMessage);
          toast.error(errorMessage);
        } finally {
          submittingRef.current = false;
          setIsSubmitting(false);
        }
      })();
    });
  };

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleClose();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              <Trans>Create Dataroom from Folder</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Create a new dataroom and add the folder &quot;{folderName}
                &quot; (and all its contents) to it.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <DialogSection className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="dataroom-name" className="text-sm font-medium">
                  <Trans>Dataroom Name</Trans>
                </label>
                <Input
                  id="dataroom-name"
                  placeholder={t`Enter dataroom name`}
                  value={dataroomName}
                  onChange={(e) => {
                    setNameOverride(e.target.value);
                    setError(null);
                  }}
                  disabled={isSubmitting}
                  autoFocus
                />
              </div>

              {error && <p className="text-destructive text-sm">{error}</p>}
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
                type="submit"
                disabled={isSubmitting || !dataroomName.trim() || !dataReady}
                loading={isSubmitting}
                icon={
                  atCapacity ? (
                    <PowerIcon className="h-4 w-4" />
                  ) : (
                    <Database className="h-4 w-4" />
                  )
                }
                text={isSubmitting ? t`Creating` : t`Create Dataroom`}
              />
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {LimitDialog}
    </>
  );
}
