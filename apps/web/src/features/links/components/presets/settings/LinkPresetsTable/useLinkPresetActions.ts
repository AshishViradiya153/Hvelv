"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type { Table } from "@hvelv/ui/types/dataTable";

import {
  deletePresetOptimistic,
  deletePresetsOptimistic,
  setDefaultPresetOptimistic,
  unsetDefaultPreset,
  type LinkPreset,
} from "@/features/sharing";

interface LinkPresetActionsProps {
  organizationSlug: string;
  organizationId: string;
}

export function useLinkPresetActions({
  organizationSlug,
  organizationId,
}: LinkPresetActionsProps) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const [isPending, setIsPending] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [isBulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [selectedLinkPreset, setSelectedLinkPreset] =
    useState<LinkPreset | null>(null);

  const selectedLinkPresetName = selectedLinkPreset?.name ?? "";

  const handleDeleteClick = useCallback((linkPreset: LinkPreset) => {
    setSelectedLinkPreset(linkPreset);
    setDeleteOpen(true);
  }, []);

  const handleSetDefault = useCallback(
    async (linkPreset: LinkPreset) => {
      if (isPending) return;
      setIsPending(true);
      try {
        const { sync } = await setDefaultPresetOptimistic(
          organizationSlug,
          organizationId,
          linkPreset,
          tr,
        );
        const result = await sync;
        if (!result.ok) {
          toast.error(result.error || t`Failed to set default link preset`);
        } else {
          toast.success(t`Default link preset updated successfully`);
        }
      } finally {
        setIsPending(false);
      }
    },
    [organizationSlug, organizationId, t, tr, isPending],
  );

  const handleUnsetDefault = useCallback(
    async (linkPreset: LinkPreset) => {
      if (isPending) return;
      setIsPending(true);
      try {
        const { sync } = await unsetDefaultPreset(
          organizationSlug,
          organizationId,
          linkPreset,
          tr,
        );
        const result = await sync;
        if (!result.ok) {
          toast.error(result.error || t`Failed to remove default link preset`);
        } else {
          toast.success(t`Default link preset removed successfully`);
        }
      } finally {
        setIsPending(false);
      }
    },
    [organizationSlug, organizationId, t, tr, isPending],
  );

  const handleBulkDeleteClick = (table: Table<LinkPreset>) => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) {
      toast.error(t`Please select at least one link preset to delete`);
      return;
    }

    setBulkDeleteOpen(true);
  };

  const handleBulkDelete = async (table: Table<LinkPreset>) => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) {
      return;
    }

    if (isPending) return;
    setIsPending(true);
    try {
      const result = await deletePresetsOptimistic(
        organizationSlug,
        organizationId,
        selectedRows,
      );
      if (!result.ok) {
        const failedCount = result.failedCount;
        const totalCount = selectedRows.length;
        toast.error(
          t`Failed to delete ${failedCount} of ${totalCount} link presets`,
        );
      } else if (selectedRows.length === 1) {
        toast.success(t`Link preset deleted successfully`);
      } else {
        const deletedCount = selectedRows.length;
        toast.success(t`${deletedCount} link presets deleted successfully`);
      }
      table.resetRowSelection();
      setBulkDeleteOpen(false);
    } finally {
      setIsPending(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedLinkPreset) return;
    if (isPending) return;

    setIsPending(true);
    try {
      const { sync } = await deletePresetOptimistic(
        organizationSlug,
        organizationId,
        selectedLinkPreset,
        tr,
      );
      const result = await sync;
      if (!result.ok) {
        toast.error(result.error || t`Failed to delete link preset`);
      } else {
        toast.success(t`Link preset deleted successfully`);
      }
      setDeleteOpen(false);
      setSelectedLinkPreset(null);
    } finally {
      setIsPending(false);
    }
  };

  return {
    isPending,
    isDeleteOpen,
    setDeleteOpen,
    isBulkDeleteOpen,
    setBulkDeleteOpen,
    selectedLinkPreset,
    setSelectedLinkPreset,
    selectedLinkPresetName,
    handleDeleteClick,
    handleSetDefault,
    handleUnsetDefault,
    handleBulkDeleteClick,
    handleBulkDelete,
    handleDelete,
  };
}
