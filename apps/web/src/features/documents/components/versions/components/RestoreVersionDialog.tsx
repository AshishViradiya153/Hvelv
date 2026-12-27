"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import type { DocVersion } from "@/features/content/server";
import { restoreVersion } from "@/lib/actions/doc";

type RestoreVersionDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  organizationId: string;
  version: DocVersion | null;
  currentVersionNumber: number;
  expectedRowVersion: number | null;
  onSuccess: (data: { affectedRoomIds: string[] }) => Promise<void> | void;
  onError?: (() => void) | undefined;
};

export function RestoreVersionDialog({
  isOpen,
  onClose,
  documentId,
  organizationId,
  version,
  currentVersionNumber,
  expectedRowVersion,
  onSuccess,
  onError,
}: RestoreVersionDialogProps) {
  const { t } = useLingui();
  const [submitting, setSubmitting] = useState(false);
  const target = version?.versionNumber;

  return (
    <ConfirmAlertDialog
      open={isOpen && version !== null}
      onOpenChange={(open) => {
        if (!open && !submitting) {
          onClose();
        }
      }}
      title={<Trans>Restore this version?</Trans>}
      descriptionAsChild
      description={
        <div className="space-y-2">
          <p>
            <Trans>Version v{target} will become the primary version.</Trans>{" "}
            <Trans>
              The current version v{currentVersionNumber} and all other versions
              stay in history.
            </Trans>
          </p>
          <p>
            <Trans>
              Every live link, room preview, search result and new download will
              serve the restored version. Files already downloaded cannot be
              recalled.
            </Trans>
          </p>
        </div>
      }
      confirmLabel={t`Restore version`}
      confirmLoading={submitting}
      onConfirm={() => {
        if (!version || submitting) return;
        if (expectedRowVersion === null) {
          toast.error(t`Document data is not loaded. Refresh and try again.`);
          return;
        }
        setSubmitting(true);
        const promise = restoreVersion({
          documentId,
          versionId: version.id,
          organizationId,
          expectedRowVersion,
        })
          .then(async (result) => {
            if (!result.success) {
              throw new Error(result.error || t`Failed to restore version`);
            }
            // Restore committed: refresh failures log, never strand the dialog.
            try {
              await onSuccess(result.data);
            } catch (error) {
              console.error("Restored but refresh failed:", error);
            }
            onClose();
            return result.data;
          })
          .finally(() => setSubmitting(false));
        toast.promise(promise, {
          loading: t`Restoring version`,
          success: (data) => {
            const restored = data.targetVersionNumber;
            return data.noOp
              ? t`Version is already primary`
              : t`Version v${restored} restored`;
          },
          error: (error) => {
            onError?.();
            return error instanceof Error
              ? error.message
              : t`Failed to restore version`;
          },
        });
      }}
    />
  );
}
