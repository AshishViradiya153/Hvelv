"use client";

import { DocumentPagesSidebar } from "@/features/documents";

export function AgreementPagesSidebar({
  isOpen,
  onOpenChange,
  linkId,
  documentName,
  assetToken,
  previewToken,
  accessReady,
  accessError,
  isAccessLoading,
  isWaitingForAccess,
  onRetryAccess,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  linkId: string;
  documentName: string;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  accessReady: boolean;
  accessError: Error | null;
  isAccessLoading: boolean;
  isWaitingForAccess: boolean;
  onRetryAccess: () => void;
}) {
  return (
    <DocumentPagesSidebar
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      linkId={linkId}
      documentName={documentName}
      assetToken={assetToken}
      previewToken={previewToken}
      accessReady={accessReady}
      accessError={accessError}
      isAccessLoading={isAccessLoading}
      isWaitingForAccess={isWaitingForAccess}
      onRetryAccess={onRetryAccess}
    />
  );
}
