"use client";

import { useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

import {
  ALL_COLS,
  colsForMode,
  DEFAULT_COLS,
  type ColMode,
  type IndexFileCol,
} from "@/features/content";
import { useLinkOptions } from "@/features/links";
import { downloadFile } from "@/lib/utils/file/downloadFile";
import { getApiRoomIndexFileUrl } from "@/lib/utils/routes/apiRoutes";

interface GenerateIndexProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  dataroomId: string;
  linkId?: string | undefined;
}

export function useGenerateIndex({
  isOpen,
  onOpenChange,
  organizationSlug,
  dataroomId,
  linkId,
}: GenerateIndexProps) {
  const { t } = useLingui();
  const [isGenerating, setIsGenerating] = useState(false);
  const [indexFormat, setIndexFormat] = useState<ExportFormat>("xlsx");
  const [selectedLinkId, setSelectedLinkId] = useState<string>("");
  const [colMode, setColMode] = useState<ColMode>("default");
  const [customCols, setCustomCols] = useState<IndexFileCol[]>([
    ...DEFAULT_COLS,
  ]);
  const [colError, setColError] = useState(false);

  const shouldLoadLinks =
    !linkId && !!organizationSlug && !!dataroomId && isOpen;

  const {
    options: eligibleLinks,
    byId: linkById,
    search: linkSearch,
    setSearch: setLinkSearch,
    isPending: linksIsPending,
  } = useLinkOptions({
    organizationSlug,
    dataRoomId: dataroomId,
    enabled: shouldLoadLinks,
  });

  // Defaults to the newest link only before a search narrows the list.
  const effectiveLinkId =
    linkId ??
    (selectedLinkId || (linkSearch ? "" : (eligibleLinks[0]?.id ?? "")));
  const selectedLink = effectiveLinkId ? linkById(effectiveLinkId) : null;
  const noLinks = !linkSearch && !linksIsPending && eligibleLinks.length === 0;

  const selected = useMemo(() => new Set(customCols), [customCols]);

  const colModeLabels = useMemo(
    (): Record<ColMode, string> => ({
      default: t`Default`,
      all: t`All columns`,
      custom: t`Custom`,
    }),
    [t],
  );

  const handleOpenChange = (open: boolean) => {
    if (isGenerating) return;
    if (!open) {
      setSelectedLinkId("");
      setColMode("default");
      setCustomCols([...DEFAULT_COLS]);
      setColError(false);
    }
    onOpenChange(open);
  };

  function setColModeValue(mode: ColMode) {
    setColMode(mode);
    setColError(false);
    if (mode === "default") setCustomCols([...DEFAULT_COLS]);
    else if (mode === "all") setCustomCols([...ALL_COLS]);
  }

  function toggleCol(col: IndexFileCol) {
    setColError(false);
    setCustomCols((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
    );
  }

  const generate = async () => {
    if (!effectiveLinkId) {
      toast.error(t`Please select a link first`);
      return;
    }

    const columns = colsForMode(colMode, ALL_COLS, DEFAULT_COLS, customCols);
    if (columns.length === 0) {
      setColError(true);
      return;
    }

    const formatLabel =
      indexFormat === "xlsx"
        ? t`Excel`
        : indexFormat === "csv"
          ? t`CSV`
          : t`JSON`;

    setIsGenerating(true);
    try {
      const downloadOperation = downloadFile({
        endpoint: getApiRoomIndexFileUrl(organizationSlug, dataroomId),
        body: {
          format: indexFormat,
          linkId: effectiveLinkId,
          columns,
        },
      });

      toast.promise(downloadOperation, {
        loading: t`Generating ${formatLabel} index`,
        success: t`${formatLabel} index downloaded`,
        error: (error) =>
          error instanceof Error
            ? error.message
            : t`Failed to generate ${formatLabel} index`,
      });
      try {
        await downloadOperation;
      } catch {
        return;
      }

      handleOpenChange(false);
    } finally {
      setIsGenerating(false);
    }
  };

  return {
    isGenerating,
    indexFormat,
    setIndexFormat,
    selectedLinkId,
    setSelectedLinkId,
    colMode,
    colModeLabels,
    setColModeValue,
    customCols,
    toggleCol,
    colError,
    eligibleLinks,
    selectedLink,
    noLinks,
    setLinkSearch,
    effectiveLinkId,
    selected,
    handleOpenChange,
    generate,
  };
}
