"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import { voidCallback } from "@/lib/utils/voidCallback";

import { AgreementsTableFrame } from "../AgreementsTableFrame";
import { useArchivedAgreementsTable } from "./useArchivedAgreementsTable";
import { useArchivedColumns } from "./useArchivedColumns";

interface ArchivedAgreementsProps {
  agreements: Agreement[];
  total: number;
  pageCount: number;
  perPage: number;
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  isLoading?: boolean | undefined;
}

export function ArchivedAgreementsTable({
  agreements,
  total,
  pageCount,
  perPage,
  organizationSlug,
  organizationId,
  onMutate,
  error,
  onRetry,
  isLoading = false,
}: ArchivedAgreementsProps) {
  const { t } = useLingui();
  const data = useArchivedAgreementsTable({
    organizationSlug,
    organizationId,
    onMutate,
  });

  const columns = useArchivedColumns({
    organizationSlug,
    handleUnarchive: voidCallback(data.handleUnarchive),
    handleDeleteClick: data.handleDeleteClick,
  });

  return (
    <AgreementsTableFrame
      agreements={agreements}
      columns={columns}
      total={total}
      pageCount={pageCount}
      perPage={perPage}
      error={error}
      onRetry={onRetry}
      isLoading={isLoading}
      filters={data.filters}
      members={data.members}
      queryKeys={{
        page: "archivedAgreementsPage",
        perPage: "archivedAgreementsPerPage",
        sort: "archivedAgreementsSort",
      }}
      pinActionsColumn
    >
      {data.deletingAgreement &&
        (() => {
          const agreementName = data.deletingAgreement.name;
          return (
            <ConfirmAlertDialog
              open={data.isDeleteOpen}
              onOpenChange={data.setDeleteOpen}
              title={t`Permanently Delete Agreement`}
              description={
                <Trans>
                  Are you sure you want to permanently delete &quot;
                  {agreementName}
                  &quot;? This will permanently remove the agreement and all its
                  files. This action cannot be undone.
                </Trans>
              }
              confirmLabel={t`Permanently Delete`}
              destructive
              onConfirm={data.handleDelete}
            />
          );
        })()}
    </AgreementsTableFrame>
  );
}
