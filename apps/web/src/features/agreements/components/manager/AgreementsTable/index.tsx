"use client";

import dynamic from "next/dynamic";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import type { AdvancedGate } from "@/features/billing";
import { voidCallback } from "@/lib/utils/voidCallback";

import { AgreementsTableFrame } from "../AgreementsTableFrame";
import { useAgreementsTable } from "./useAgreementsTable";
import { useAgreementsTableColumns } from "./useAgreementsTableColumns";

const ArchiveAgreementDialog = dynamic(
  () =>
    import("@/features/agreements/components/manager/dialogs/ArchiveAgreementDialog").then(
      (m) => ({
        default: m.ArchiveAgreementDialog,
      }),
    ),
  {
    ssr: false,
  },
);

const RenameAgreementDialog = dynamic(
  () =>
    import("@/features/agreements/components/manager/dialogs/RenameAgreementDialog").then(
      (m) => ({
        default: m.RenameAgreementDialog,
      }),
    ),
  {
    ssr: false,
  },
);

const ReplaceAgreementButton = dynamic(
  () =>
    import("@/features/agreements/components/manager/dialogs/ReplaceAgreementButton").then(
      (m) => ({
        default: m.ReplaceAgreementButton,
      }),
    ),
  {
    ssr: false,
  },
);

interface AgreementsTableProps {
  agreements: Agreement[];
  total: number;
  pageCount: number;
  perPage: number;
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  ndaGate: AdvancedGate;
  isLoading?: boolean | undefined;
}

export function AgreementsTable({
  agreements,
  total,
  pageCount,
  perPage,
  organizationSlug,
  organizationId,
  onMutate,
  error,
  onRetry,
  ndaGate,
  isLoading = false,
}: AgreementsTableProps) {
  const data = useAgreementsTable({
    organizationSlug,
    organizationId,
    onMutate,
    ndaGate,
  });

  const columns = useAgreementsTableColumns({
    organizationSlug,
    ndaGate,
    handleRenameClick: data.handleRenameClick,
    handleArchiveClick: data.handleArchiveClick,
    handleReplaceClick: (agreement) =>
      ndaGate.guard(() => data.setReplacingAgreementId(agreement.id)),
    handleUnarchive: voidCallback(data.handleUnarchive),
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
        page: "agreementsPage",
        perPage: "agreementsPerPage",
        sort: "agreementsSort",
      }}
    >
      {data.selectedAgreement && (
        <RenameAgreementDialog
          isOpen={data.isRenameOpen}
          onClose={() => {
            data.setRenameOpen(false);
            data.setSelectedAgreement(null);
          }}
          agreementId={data.selectedAgreement.id}
          agreementName={data.selectedAgreement.name}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          onSuccess={data.handleRenameSuccess}
        />
      )}
      {data.replacingAgreementId && (
        <ReplaceAgreementButton
          key={data.replacingAgreementId} // Remount per agreement to reset upload state
          documentId={data.replacingAgreementId}
          organizationSlug={organizationSlug}
          documentContentType={
            agreements.find((a) => a.id === data.replacingAgreementId)?.document
              ?.contentType
          }
          documentType={
            agreements.find((a) => a.id === data.replacingAgreementId)?.document
              ?.type || undefined
          }
          onSuccess={() => {
            data.setReplacingAgreementId(null);
            data.refreshAgreements();
          }}
        />
      )}
      {data.archivingAgreement && (
        <ArchiveAgreementDialog
          isOpen={data.isArchiveOpen}
          onClose={() => {
            data.setArchiveOpen(false);
            data.setArchivingAgreement(null);
          }}
          documentId={data.archivingAgreement.id}
          agreementName={data.archivingAgreement.name}
          affectedLinksCount={data.archivingAgreement._count.links}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          onSuccess={data.refreshAgreements}
        />
      )}
    </AgreementsTableFrame>
  );
}
