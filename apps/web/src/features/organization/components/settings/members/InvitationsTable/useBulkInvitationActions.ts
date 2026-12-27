"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { Table } from "@hvelv/ui/types/dataTable";

import type { Invitation } from "@/features/sharing";
import { orgFetch } from "@/lib/fetcher";

import { getValidSelectedRows } from "./invitationSelection";
import { useBulkAcceptInvitations } from "./useBulkAcceptInvitations";

type BulkInvitationActionsOptions = {
  isIncoming: boolean;
  afterMutation: () => void;
};

export function useBulkInvitationActions({
  isIncoming,
  afterMutation,
}: BulkInvitationActionsOptions) {
  const { t } = useLingui();
  const accept = useBulkAcceptInvitations({ isIncoming, afterMutation });
  const [isBulkCancelPending, setIsBulkCancelPending] = useState(false);
  const [isBulkDeclinePending, setIsBulkDeclinePending] = useState(false);
  const [isBulkCancelOpen, setBulkCancelOpen] = useState(false);
  const [isBulkDeclineOpen, setBulkDeclineOpen] = useState(false);

  const handleBulkDeclineClick = useCallback(
    (table: Table<Invitation>) => {
      const selected = getValidSelectedRows(table, true);

      if (selected.length === 0) {
        toast.error(t`Please select at least one valid invitation`);
        return;
      }

      setBulkDeclineOpen(true);
    },
    [t],
  );

  const handleBulkDecline = useCallback(
    (table: Table<Invitation>) => {
      const selected = getValidSelectedRows(table, true);

      if (selected.length === 0) {
        setBulkDeclineOpen(false);
        return;
      }

      const selectedCount = selected.length;
      setIsBulkDeclinePending(true);
      const promise = (async () => {
        let successCount = 0;
        let errorCount = 0;
        const results = await Promise.allSettled(
          selected.map(async (invitation) => {
            if (!invitation.organization?.slug) {
              return { ok: false };
            }

            try {
              const response = await orgFetch(`/api/invitations/decline`, {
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
          throw new Error(t`Failed to decline ${failedCount} invitation(s)`);
        }

        setBulkDeclineOpen(false);
        table.resetRowSelection();
        afterMutation();

        return { successCount, errorCount };
      })().finally(() => {
        setIsBulkDeclinePending(false);
      });

      toast.promise(promise, {
        loading: t`Declining ${selectedCount} invitation(s)...`,
        success: (result) => {
          const declinedCount = result.successCount;
          const failedCount = result.errorCount;
          if (failedCount > 0) {
            return t`Declined ${declinedCount} invitation(s), ${failedCount} failed`;
          }
          return t`Successfully declined ${declinedCount} invitation(s)`;
        },
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to decline invitations`,
      });
    },
    [afterMutation, t],
  );

  const handleBulkCancelClick = useCallback(
    (table: Table<Invitation>) => {
      const selected = table
        .getFilteredSelectedRowModel()
        .rows.map((r) => r.original);

      if (selected.length === 0) {
        toast.error(t`Please select at least one invitation`);
        return;
      }

      setBulkCancelOpen(true);
    },
    [t],
  );

  const handleBulkCancel = useCallback(
    (table: Table<Invitation>) => {
      const selected = table
        .getFilteredSelectedRowModel()
        .rows.map((r) => r.original);

      if (selected.length === 0) {
        setBulkCancelOpen(false);
        return;
      }

      const selectedCount = selected.length;
      setIsBulkCancelPending(true);
      const promise = (async () => {
        let successCount = 0;
        let errorCount = 0;
        const results = await Promise.allSettled(
          selected.map(async (invitation) => {
            try {
              const response = await orgFetch(
                `/api/v1/invitations/${encodeURIComponent(invitation.id)}/cancel`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": crypto.randomUUID(),
                  },
                  body: JSON.stringify({ invitationId: invitation.id }),
                },
              );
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
          throw new Error(t`Failed to cancel ${failedCount} invitation(s)`);
        }

        setBulkCancelOpen(false);
        table.resetRowSelection();
        afterMutation();

        return { successCount, errorCount };
      })().finally(() => {
        setIsBulkCancelPending(false);
      });

      toast.promise(promise, {
        loading: t`Cancelling ${selectedCount} invitation(s)...`,
        success: (result) => {
          const cancelledCount = result.successCount;
          const failedCount = result.errorCount;
          if (failedCount > 0) {
            return t`Cancelled ${cancelledCount} invitation(s), ${failedCount} failed`;
          }
          return t`Successfully cancelled ${cancelledCount} invitation(s)`;
        },
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to cancel invitations`,
      });
    },
    [afterMutation, t],
  );

  return {
    ...accept,
    isBulkCancelPending,
    isBulkDeclinePending,
    isBulkCancelOpen,
    isBulkDeclineOpen,
    setBulkCancelOpen,
    setBulkDeclineOpen,
    handleBulkDeclineClick,
    handleBulkDecline,
    handleBulkCancelClick,
    handleBulkCancel,
  };
}
