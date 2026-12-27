"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useUnsavedCloseGuard } from "@/components/common/useUnsavedCloseGuard";
import { useBulkLinks } from "@/features/links/components/hooks/useBulkLinks";
import { useFileRequestDestination } from "@/features/links/components/hooks/useFileRequestDestination";
import { getBoolColumnDefaults } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import {
  MAX_BULK_LINK_ROWS,
  readBulkLinkCsvFile,
} from "@/features/links/shared/bulk/bulkCsvImport.ts";
import {
  getLinkCreateContext,
  getTemplateSuffix,
} from "@/features/links/shared/core/linkCreateContext.ts";
import { bulkLinks } from "@/lib/actions/linkBulk";
import { invalidateOrgLinks } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";

export interface BulkLinksSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  organizationSlug: string;
  resourceName: string;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  documentDownloadOnly?: boolean | undefined;
  documentType?: string | null | undefined;
  linkPresets: Array<{ id: string; name: string; isDefault: boolean }>;
  fileRequestMode?: boolean | undefined;
}

type BulkLinksSheetOptions = Omit<BulkLinksSheetProps, "resourceName">;

export function useBulkLinksSheet({
  isOpen,
  onOpenChange,
  organizationId,
  organizationSlug,
  documentId,
  dataRoomId,
  groupId,
  documentDownloadOnly = false,
  documentType,
  linkPresets,
  fileRequestMode = false,
}: BulkLinksSheetOptions) {
  const { t } = useLingui();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [showPasswordNotice, setShowPasswordNotice] = useState(false);

  const fileRequestDestination = useFileRequestDestination({
    enabled: isOpen && fileRequestMode,
    organizationId,
  });
  const isDataroom = Boolean(dataRoomId);
  const bulk = useBulkLinks({
    organizationId,
    isDataroom,
    documentDownloadOnly,
    documentType,
    fileRequestMode,
  });
  const presetOptions = useMemo(
    () =>
      linkPresets.map((p) => ({
        value: p.id,
        label: p.isDefault ? `${p.name} (${t`default`})` : p.name,
      })),
    [linkPresets, t],
  );
  const hasPresets = linkPresets.length > 0;
  const defaultPresetId = useMemo(
    () => linkPresets.find((linkPreset) => linkPreset.isDefault)?.id ?? "",
    [linkPresets],
  );

  // Auto-apply the org default once per open; never overrides a user choice.
  const { presetId: bulkPresetId, step: bulkStep, selectPreset } = bulk;
  const didAutoApplyDefaultRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen) {
      didAutoApplyDefaultRef.current = false;
      return;
    }
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    if (didAutoApplyDefaultRef.current) return;
    if (bulkStep !== "defaults") return;
    if (bulkPresetId) {
      didAutoApplyDefaultRef.current = true;
      return;
    }
    // Presets may load after open; retry when they arrive.
    if (!defaultPresetId) return;
    didAutoApplyDefaultRef.current = true;
    void selectPreset(defaultPresetId);
  }, [isOpen, bulkStep, bulkPresetId, defaultPresetId, selectPreset]);
  const bulkHasChanges = useCallback(
    () => bulk.isDirty && bulk.step === "review",
    [bulk.isDirty, bulk.step],
  );
  const resetAndClose = useCallback(() => {
    bulk.reset();
    setShowPasswordNotice(false);
    if (fileRequestMode) fileRequestDestination.reset();
    onOpenChange(false);
  }, [
    bulk,
    fileRequestDestination,
    fileRequestMode,
    onOpenChange,
    setShowPasswordNotice,
  ]);

  const {
    showCloseDialog,
    setShowCloseDialog,
    requestClose,
    discardAndClose,
    handleOpenChange,
    guardDismiss,
  } = useUnsavedCloseGuard({
    hasChanges: bulkHasChanges,
    onClose: resetAndClose,
  });
  const handleStartEmpty = useCallback(() => {
    if (fileInputRef.current) fileInputRef.current.value = "";
    setShowPasswordNotice(false);
    bulk.startEmpty();
  }, [bulk]);

  const handleFile = useCallback(
    async (file: File) => {
      const result = await readBulkLinkCsvFile(file);

      if (result.kind !== "success") {
        if (result.kind === "too_large") {
          const maxMb = result.maxMb;
          toast.error(t`CSV file is too large. Maximum size is ${maxMb} MB.`);
        } else if (result.kind === "not_csv") {
          toast.error(t`Please upload a CSV file (.csv).`);
        } else {
          toast.error(t`No valid rows found in the CSV file.`);
        }
        return;
      }

      bulk.setRowsFromCsv(result.rows);
      const mappedColumnCount = result.mappedColumnCount;
      const rowCount = result.rowCount;
      const ignoredColumnCount = result.ignoredColumnCount;
      const details: string[] = [
        t`Mapped ${mappedColumnCount} columns`,
        t`${rowCount} rows`,
      ];
      if (ignoredColumnCount > 0) {
        details.push(t`${ignoredColumnCount} unknown column(s) ignored`);
      }
      toast.success(t`CSV imported`, { description: details.join(" · ") });
      if (result.truncated) {
        toast.warning(
          t`Only the first ${MAX_BULK_LINK_ROWS} rows were imported. Remove extra rows and import again if needed.`,
        );
      }
      if (result.hasPasswords) {
        setShowPasswordNotice(true);
      }
      bulk.setStep("review");
    },
    [bulk, t],
  );

  const handleSelectPreset = useCallback(
    async (value: string) => {
      if (!value) {
        await selectPreset("");
        return;
      }
      const ok = await selectPreset(value);
      if (!ok) {
        toast.error(t`Failed to load preset. Using default link settings.`);
      }
    },
    [selectPreset, t],
  );

  const handleCreate = useCallback(async () => {
    if (bulk.validRows.length === 0) {
      toast.error(t`No valid rows to create.`);
      return;
    }

    if (fileRequestMode && fileRequestDestination.needsDataRoom) {
      toast.error(t`Select a data room`);
      return;
    }

    setIsCreating(true);
    // One key per submission; retries replay the stored outcome instead of
    // creating a second batch.
    idempotencyKeyRef.current ??= createActionKey();

    try {
      const result = await bulkLinks({
        organizationId,
        idempotencyKey: idempotencyKeyRef.current,
        documentId,
        dataRoomId,
        groupId,
        presetId: bulk.presetId || undefined,
        rows: bulk.validRows,
        documentDownloadOnly,
        ...(fileRequestMode
          ? { fileRequestMode: true, ...fileRequestDestination.params }
          : {}),
      });
      if (!result.success) {
        if (
          result.code === "idempotency_key_reuse" ||
          result.code === "idempotency_key_conflict"
        ) {
          // Edited retry under a consumed key: rotate for the next attempt.
          idempotencyKeyRef.current = createActionKey();
        }
        toast.error(result.error);
        return;
      }

      idempotencyKeyRef.current = null;
      bulk.setResults(result.data);
      bulk.setStep("results");
      bulk.setIsDirty(false);
      void invalidateOrgLinks(organizationSlug);
      const createdCount = result.data.created.length;
      const failedCount = result.data.failed.length;
      toast.success(
        fileRequestMode
          ? t`Created ${createdCount} collect link(s)`
          : t`Created ${createdCount} link(s)`,
        failedCount > 0
          ? {
              description: t`${failedCount} failed`,
            }
          : undefined,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Something went wrong`,
      );
    } finally {
      setIsCreating(false);
    }
  }, [
    bulk,
    fileRequestMode,
    fileRequestDestination.needsDataRoom,
    fileRequestDestination.params,
    organizationId,
    organizationSlug,
    documentId,
    dataRoomId,
    groupId,
    documentDownloadOnly,
    t,
  ]);

  const preset = bulk.preset;
  const presetName =
    linkPresets.find((linkPreset) => linkPreset.id === bulk.presetId)?.name ??
    preset.name;

  const confirmLabel = bulk.presetId
    ? t`preset "${presetName}"`
    : t`default link settings`;

  const boolDefaults = useMemo(
    () =>
      getBoolColumnDefaults(preset, {
        documentType,
        documentDownloadOnly,
        isDataroom,
        fileRequestMode,
      }),
    [preset, documentType, documentDownloadOnly, isDataroom, fileRequestMode],
  );

  const validCount = bulk.summary.valid;
  const createdCount = bulk.results?.created.length ?? 0;
  const templateSuffix = useMemo(
    () =>
      getTemplateSuffix(
        getLinkCreateContext({
          documentType,
          documentDownloadOnly,
          isDataroom,
          fileRequestMode,
        }),
      ),
    [documentType, documentDownloadOnly, isDataroom, fileRequestMode],
  );

  const createPrefix = fileRequestMode
    ? t`Create collect links from CSV`
    : t`Create links from CSV`;
  const stepTitle = (() => {
    switch (bulk.step) {
      case "defaults":
        return t`${createPrefix} (step 1 of 4)`;
      case "upload":
        return t`${createPrefix} (step 2 of 4)`;
      case "review":
        return fileRequestMode
          ? t`Review collect links (step 3 of 4)`
          : t`Review links (step 3 of 4)`;
      case "results":
        return t`Done`;
    }
  })();

  const handleCreateMore = useCallback(() => {
    bulk.setResults(null);
    bulk.clearRows();
    setShowPasswordNotice(false);
    bulk.setStep("upload");
  }, [bulk]);

  return {
    bulk,
    isCreating,
    showPasswordNotice,
    fileInputRef,
    fileRequestDestination,
    isDataroom,
    presetOptions,
    hasPresets,
    showCloseDialog,
    setShowCloseDialog,
    requestClose,
    discardAndClose,
    handleOpenChange,
    guardDismiss,
    handleStartEmpty,
    handleFile,
    handleCreate,
    handleCreateMore,
    handleSelectPreset,
    presetName,
    confirmLabel,
    boolDefaults,
    validCount,
    createdCount,
    templateSuffix,
    stepTitle,
  };
}
