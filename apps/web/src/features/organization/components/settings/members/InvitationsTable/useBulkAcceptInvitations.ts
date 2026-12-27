"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { Table } from "@hvelv/ui/types/dataTable";

import { refreshSession } from "@/features/auth";
import type { Invitation } from "@/features/sharing";
import { orgFetch } from "@/lib/fetcher";

import { getValidSelectedRows } from "./invitationSelection";

type BulkAcceptOptions = {
  isIncoming: boolean;
  afterMutation: () => void;
};

export function useBulkAcceptInvitations({
  isIncoming,
  afterMutation,
}: BulkAcceptOptions) {
  const { t } = useLingui();
  const router = useRouter();
  const [isBulkAcceptPending, setIsBulkAcceptPending] = useState(false);

  const handleBulkAcceptClick = useCallback(
    (table: Table<Invitation>) => {
      const selected = getValidSelectedRows(table, isIncoming);

      if (selected.length === 0) {
        toast.error(t`Please select at least one valid invitation`);
        return;
      }

      const selectedCount = selected.length;
      setIsBulkAcceptPending(true);
      const promise = (async () => {
        let successCount = 0;
        let errorCount = 0;
        const results = await Promise.allSettled(
          selected.map(async (invitation) => {
            if (!invitation.organization?.slug) {
              return { ok: false };
            }

            try {
              const response = await orgFetch(`/api/invitations/accept`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({
                  invitationId: invitation.id,
                }),
              });

              return { ok: response.ok };
            } catch {
              return { ok: false };
            }
          }),
        );

        for (const r of results) {
          if (r.status === "fulfilled" && r.value.ok) successCount++;
          else errorCount++;
        }

        if (errorCount > 0 && successCount === 0) {
          const failedCount = errorCount;
          throw new Error(t`Failed to accept ${failedCount} invitation(s)`);
        }

        if (successCount > 0) {
          await refreshSession();
        }

        if (successCount === selectedCount) {
          const firstOrg = selected.find((inv) => inv.organization?.slug);
          if (firstOrg?.organization?.slug) {
            router.replace(`/organization/${firstOrg.organization.slug}`);
          }
        }

        table.resetRowSelection();
        afterMutation();

        return { successCount, errorCount };
      })().finally(() => {
        setIsBulkAcceptPending(false);
      });

      toast.promise(promise, {
        loading: t`Accepting ${selectedCount} invitation(s)...`,
        success: (result) => {
          const acceptedCount = result.successCount;
          const failedCount = result.errorCount;
          if (failedCount > 0) {
            return t`Accepted ${acceptedCount} invitation(s), ${failedCount} failed`;
          }
          return t`Successfully accepted ${acceptedCount} invitation(s)`;
        },
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to accept invitations`,
      });
    },
    [router, isIncoming, afterMutation, t],
  );

  return { isBulkAcceptPending, handleBulkAcceptClick };
}
