"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Table } from "@hvelv/ui/types/dataTable";

import type { Member } from "@/features/organization/hooks/members/useMembers";
import { orgFetch } from "@/lib/fetcher";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";

type BulkMemberActionsOptions = {
  organizationSlug: string;
  memberUrl: (memberId: string) => string;
  invalidateMembers: () => Promise<unknown[]>;
  currentUserEmail: string | null | undefined;
  onMutate?: (() => void) | undefined;
};

export function useBulkMemberActions({
  organizationSlug,
  memberUrl,
  invalidateMembers,
  currentUserEmail,
  onMutate,
}: BulkMemberActionsOptions) {
  const { t } = useLingui();
  const [isBulkRemoveOpen, setBulkRemoveOpen] = useState(false);

  const bulkRemoveMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.members(organizationSlug, "bulk-remove"),
      mutationFn: async (memberIds: string[]) => {
        const succeeded: string[] = [];
        const failed: string[] = [];
        for (let i = 0; i < memberIds.length; i += 25) {
          const chunk = memberIds.slice(i, i + 25);
          const results = await Promise.all(
            chunk.map((memberId) =>
              orgFetch(memberUrl(memberId), { method: "DELETE" }).then(
                (response) => response.ok,
                () => false,
              ),
            ),
          );
          chunk.forEach((id, index) => {
            (results[index] ? succeeded : failed).push(id);
          });
        }
        return { succeeded, failed };
      },
      invalidate: invalidateMembers,
      invalidateOn: "settled",
    }),
  );
  const bulkRemove = bulkRemoveMutation.mutateAsync;

  const getValidSelectedRows = useCallback(
    (table: Table<Member>) => {
      const selectedMembers: Member[] = [];
      for (const row of table.getFilteredSelectedRowModel().rows) {
        const member = row.original;
        if (member.role === "owner") continue;
        if (currentUserEmail === member.user.email) continue;
        selectedMembers.push(member);
      }
      return selectedMembers;
    },
    [currentUserEmail],
  );

  const handleBulkRemoveClick = (table: Table<Member>) => {
    if (getValidSelectedRows(table).length === 0) return;
    setBulkRemoveOpen(true);
  };

  const handleBulkRemove = useCallback(
    async (table: Table<Member>) => {
      const selectedRows = getValidSelectedRows(table);
      const lengthOfRemovedMembers = selectedRows.length;
      if (lengthOfRemovedMembers === 0) return;

      try {
        const { succeeded, failed } = await bulkRemove(
          selectedRows.map((member) => member.id),
        );

        const failedCount = failed.length;
        const succeededCount = succeeded.length;
        if (failedCount > 0) {
          toast.error(
            t`Failed to remove ${failedCount} member(s). Please try again.`,
          );
          table.setRowSelection(
            Object.fromEntries(failed.map((id) => [id, true])),
          );
        } else {
          toast.success(t`Successfully removed ${succeededCount} member(s)`);
          onMutate?.();
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to remove members`,
        );
      } finally {
        setBulkRemoveOpen(false);
      }
    },
    [bulkRemove, getValidSelectedRows, onMutate, t],
  );

  return {
    isBulkRemoveOpen,
    setBulkRemoveOpen,
    isBulkRemovePending: bulkRemoveMutation.isPending,
    handleBulkRemoveClick,
    handleBulkRemove,
  };
}
