"use client";

import { useLingui } from "@lingui/react/macro";

import { RenameItemDialog } from "@/components/common/RenameItemDialog";
import { renameDocument } from "@/lib/actions/doc";
import { invalidateOrgDocs } from "@/lib/query/invalidation";

interface RenameAgreementDialogProps {
  isOpen: boolean;
  onClose: () => void;
  agreementId: string;
  agreementName: string;
  organizationId: string;
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
}

export function RenameAgreementDialog({
  isOpen,
  onClose,
  agreementId,
  agreementName,
  organizationId,
  organizationSlug,
  onSuccess,
}: RenameAgreementDialogProps) {
  const { t } = useLingui();

  return (
    <RenameItemDialog
      isOpen={isOpen}
      onClose={onClose}
      defaultName={agreementName}
      title={t`Rename Agreement`}
      label={t`Name`}
      placeholder={t`Enter agreement name`}
      submitButtonText={t`Rename Agreement`}
      itemType="agreement"
      itemLabel={t`agreement`}
      onSubmit={async ({ name }) => {
        const trimmed = name.trim();
        const result = await renameDocument({
          documentId: agreementId,
          organizationId,
          name: trimmed,
        });
        if (!result.success) {
          return {
            success: false,
            error: result.error,
          };
        }
        await invalidateOrgDocs(organizationSlug);
        return {
          success: true,
          data: { id: agreementId, name: trimmed },
        };
      }}
      onSuccess={() => onSuccess?.()}
    />
  );
}
