"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import {
  useAgreementsFilters,
  useAgreementsListRefresh,
} from "@/features/content";
import { useMemberOptions } from "@/features/organization";
import { unarchiveAgreement } from "@/lib/actions/agreement";

interface AgreementsCommonOptions {
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
}

export function useAgreementsCommon({
  organizationSlug,
  organizationId,
  onMutate,
}: AgreementsCommonOptions) {
  const { t } = useLingui();
  const refreshAgreements = useAgreementsListRefresh(
    organizationSlug,
    onMutate,
  );
  const { members } = useMemberOptions({
    organizationSlug,
    organizationId,
    all: true,
  });
  const filters = useAgreementsFilters(members);

  const handleUnarchive = useCallback(
    async (agreement: Agreement) => {
      toast.promise(
        unarchiveAgreement({
          documentId: agreement.id,
          organizationId,
        }).then((result) => {
          if (!result.success) {
            throw new Error(result.error || t`Failed to unarchive agreement`);
          }
          refreshAgreements();
          return result;
        }),
        {
          loading: t`Unarchiving agreement...`,
          success: t`Agreement unarchived successfully`,
          error: (err) =>
            err instanceof Error
              ? err.message
              : t`Failed to unarchive agreement`,
        },
      );
    },
    [organizationId, refreshAgreements, t],
  );

  return {
    t,
    refreshAgreements,
    members,
    filters,
    handleUnarchive,
  };
}
