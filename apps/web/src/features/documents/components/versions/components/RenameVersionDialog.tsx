"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { RenameFileDialog } from "@/features/documents/components/dialogs/RenameFileDialog";
import { renameVersion } from "@/lib/actions/doc";

type RenameVersionDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  versionId: string;
  organizationId: string;
  fileName: string;
  onSuccess?: ((newName: string) => void) | undefined;
};

export function RenameVersionDialog({
  isOpen,
  onClose,
  documentId,
  versionId,
  organizationId,
  fileName,
  onSuccess,
}: RenameVersionDialogProps) {
  const { t } = useLingui();

  return (
    <RenameFileDialog
      isOpen={isOpen}
      onClose={onClose}
      fileName={fileName}
      title={<Trans>Rename Version</Trans>}
      label={<Trans>File Name</Trans>}
      placeholder={t`Enter file name`}
      submitText={t`Rename`}
      descriptionLabel={t`version`}
      onSubmit={async (name) => {
        const result = await renameVersion({
          documentId,
          versionId,
          organizationId,
          name,
        });
        if (!result.success) {
          return {
            success: false,
            error: result.error,
          };
        }
        return { success: true };
      }}
      onSuccess={onSuccess}
    />
  );
}
