"use client";

import { useCallback, useState } from "react";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import type { AdvancedGate } from "@/features/billing";

import { useAgreementsCommon } from "../useAgreementsCommon";

interface AgreementsTableOptions {
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
  ndaGate: AdvancedGate;
}

export function useAgreementsTable({
  organizationSlug,
  organizationId,
  onMutate,
  ndaGate,
}: AgreementsTableOptions) {
  const { t, refreshAgreements, members, filters, handleUnarchive } =
    useAgreementsCommon({ organizationSlug, organizationId, onMutate });
  const [isRenameOpen, setRenameOpen] = useState(false);
  const [selectedAgreement, setSelectedAgreement] = useState<Agreement | null>(
    null,
  );
  const [replacingAgreementId, setReplacingAgreementId] = useState<
    string | null
  >(null);
  const [archivingAgreement, setArchivingAgreement] =
    useState<Agreement | null>(null);
  const [isArchiveOpen, setArchiveOpen] = useState(false);

  const handleRenameSuccess = useCallback(() => {
    refreshAgreements();
  }, [refreshAgreements]);

  const handleRenameClick = useCallback((agreement: Agreement) => {
    setSelectedAgreement(agreement);
    setRenameOpen(true);
  }, []);

  const handleArchiveClick = useCallback((agreement: Agreement) => {
    setArchivingAgreement(agreement);
    setArchiveOpen(true);
  }, []);

  return {
    t,
    members,
    filters,
    ndaGate,
    isRenameOpen,
    setRenameOpen,
    selectedAgreement,
    setSelectedAgreement,
    replacingAgreementId,
    setReplacingAgreementId,
    archivingAgreement,
    setArchivingAgreement,
    isArchiveOpen,
    setArchiveOpen,
    refreshAgreements,
    handleRenameSuccess,
    handleRenameClick,
    handleArchiveClick,
    handleUnarchive,
  };
}
