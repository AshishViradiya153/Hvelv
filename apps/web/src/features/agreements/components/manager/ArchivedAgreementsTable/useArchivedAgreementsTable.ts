"use client";

import { useCallback, useState } from "react";
import { msg } from "@lingui/core/macro";
import { toast } from "sonner";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import { deleteAgreement } from "@/lib/actions/agreement";
import {
  invalidateOrgDocs,
  invalidateOrgLinks,
} from "@/lib/query/invalidation";

import { useAgreementsCommon } from "../useAgreementsCommon";

interface ArchivedAgreementsOptions {
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
}

export function useArchivedAgreementsTable({
  organizationSlug,
  organizationId,
  onMutate,
}: ArchivedAgreementsOptions) {
  const { t, refreshAgreements, members, filters, handleUnarchive } =
    useAgreementsCommon({ organizationSlug, organizationId, onMutate });
  const [deletingAgreement, setDeletingAgreement] = useState<Agreement | null>(
    null,
  );
  const [isDeleteOpen, setDeleteOpen] = useState(false);

  const handleDeleteClick = useCallback((agreement: Agreement) => {
    setDeletingAgreement(agreement);
    setDeleteOpen(true);
  }, []);

  const handleDelete = async () => {
    if (!deletingAgreement) return;

    toast.promise(
      deleteAgreement({
        documentId: deletingAgreement.id,
        organizationId,
      }).then((result) => {
        if (!result.success) {
          throw new Error(result.error || t(msg`Failed to delete agreement`));
        }
        refreshAgreements();
        // Deletion detaches the agreement from links and removes the
        // document: both lists are stale now, not just the agreements list.
        void Promise.all([
          invalidateOrgLinks(organizationSlug),
          invalidateOrgDocs(organizationSlug),
        ]);
        setDeleteOpen(false);
        setDeletingAgreement(null);
        return result;
      }),
      {
        loading: t(msg`Deleting agreement...`),
        success: t(msg`Agreement deleted successfully`),
        error: (err) =>
          err instanceof Error
            ? err.message
            : t(msg`Failed to delete agreement`),
      },
    );
  };

  return {
    t,
    members,
    filters,
    deletingAgreement,
    isDeleteOpen,
    setDeleteOpen,
    refreshAgreements,
    handleUnarchive,
    handleDeleteClick,
    handleDelete,
  };
}
