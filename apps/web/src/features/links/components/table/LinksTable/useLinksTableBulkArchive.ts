"use client";

import { useCallback } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { Link } from "@/features/links/hooks/useLinks";
import { archiveLink } from "@/lib/actions/link";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { invalidateOrgLinks } from "@/lib/query/invalidation";

import type { LinksTableStateApi } from "./useLinksTableState";

function anyArchiveSucceeded(
  results: ReadonlyArray<{ success: boolean }>,
): boolean {
  return results.some((result) => result.success);
}

function partitionArchiveResults(
  links: readonly { id: string }[],
  results: readonly { success: boolean }[],
): { succeededIds: string[]; failedIds: string[] } {
  const succeededIds: string[] = [];
  const failedIds: string[] = [];
  links.forEach((link, index) => {
    (results[index]?.success ? succeededIds : failedIds).push(link.id);
  });
  return { succeededIds, failedIds };
}

interface BulkArchiveOptions {
  state: LinksTableStateApi;
  onClearSelection: () => void;
  onRetainSelection: (ids: string[]) => void;
}

export function useLinksTableBulkArchive({
  state,
  onClearSelection,
  onRetainSelection,
}: BulkArchiveOptions) {
  const { t } = useLingui();
  const {
    organizationId,
    organizationSlug,
    startTransition,
    isArchivedView,
    bulkArchiveLinks,
    setBulkArchiveLinks,
    setBulkArchiveOpen,
  } = state;

  const handleBulkArchive = useCallback(
    (links: Link[]) => {
      setBulkArchiveLinks(links);
      setBulkArchiveOpen(true);
    },
    [setBulkArchiveLinks, setBulkArchiveOpen],
  );

  const handleBulkArchiveClose = useCallback(() => {
    setBulkArchiveOpen(false);
    setBulkArchiveLinks([]);
  }, [setBulkArchiveOpen, setBulkArchiveLinks]);

  const handleBulkArchiveConfirm = useCallback(async () => {
    if (bulkArchiveLinks.length === 0) return;

    const shouldArchive = !isArchivedView;

    startTransition(async () => {
      const results = await mapWithConcurrency(
        bulkArchiveLinks,
        8,
        async (link) => {
          try {
            return await archiveLink({
              linkId: link.id,
              organizationId,
              isArchived: shouldArchive,
            });
          } catch {
            return { success: false, error: t`Request failed` };
          }
        },
      );

      const failed = results.filter((r) => !r.success);
      const totalCount = bulkArchiveLinks.length;
      const failedCount = failed.length;

      const linksLabel = plural(totalCount, {
        one: "# link",
        other: "# links",
      });

      if (failedCount > 0) {
        toast.error(
          shouldArchive
            ? t`Failed to archive ${failedCount} of ${linksLabel}`
            : t`Failed to unarchive ${failedCount} of ${linksLabel}`,
        );
      } else {
        toast.success(
          shouldArchive
            ? t`Successfully archived ${linksLabel}`
            : t`Successfully unarchived ${linksLabel}`,
        );
      }
      if (anyArchiveSucceeded(results)) {
        await invalidateOrgLinks(organizationSlug);
      }

      handleBulkArchiveClose();
      const { failedIds } = partitionArchiveResults(bulkArchiveLinks, results);
      if (failedIds.length > 0) onRetainSelection(failedIds);
      else onClearSelection();
    });
  }, [
    bulkArchiveLinks,
    organizationId,
    organizationSlug,
    handleBulkArchiveClose,
    startTransition,
    onClearSelection,
    onRetainSelection,
    isArchivedView,
    t,
  ]);

  return {
    handleBulkArchive,
    handleBulkArchiveClose,
    handleBulkArchiveConfirm,
  };
}

export type LinksTableBulkArchiveApi = ReturnType<
  typeof useLinksTableBulkArchive
>;
