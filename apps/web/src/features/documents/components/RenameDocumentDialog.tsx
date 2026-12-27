"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { patchLibraryNode, patchRoomNode } from "@/features/content";
import { RenameFileDialog } from "@/features/documents/components/dialogs/RenameFileDialog";
import { renameDocument } from "@/lib/actions/doc";

type RenameDocumentDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentName: string;
  organizationId: string;
  /** Placement id - PATCH /api/v1/nodes or room nodes when dataRoomId set. */
  nodeId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  onSuccess?: ((newName: string) => void) | undefined;
};

export function RenameDocumentDialog({
  isOpen,
  onClose,
  documentId,
  documentName,
  organizationId,
  nodeId,
  dataRoomId,
  space,
  onSuccess,
}: RenameDocumentDialogProps) {
  const { t } = useLingui();

  return (
    <RenameFileDialog
      isOpen={isOpen}
      onClose={onClose}
      fileName={documentName}
      title={<Trans>Rename Document</Trans>}
      label={<Trans>Document Name</Trans>}
      placeholder={t`Enter document name`}
      submitText={t`Rename Document`}
      descriptionLabel={t`document`}
      onSubmit={async (name) => {
        const result = nodeId
          ? dataRoomId
            ? await patchRoomNode({ dataRoomId, nodeId, name })
            : await patchLibraryNode({
                nodeId,
                name,
                space: space === "personal" ? "personal" : undefined,
              })
          : await renameDocument({ documentId, organizationId, name });
        if (!result.success) {
          return {
            success: false,
            error: result.error ?? t`Failed to rename document`,
          };
        }
        return { success: true };
      }}
      onSuccess={onSuccess}
    />
  );
}
