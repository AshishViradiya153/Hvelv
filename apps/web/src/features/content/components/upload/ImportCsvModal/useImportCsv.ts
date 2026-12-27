"use client";

import { useCallback, useState } from "react";

import type { ContentFilter } from "@/lib/constants";

export type ImportCsvOptions = {
  organizationSlug: string;
  dataRoomId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  parentFolderId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  onSuccess?: (() => void | Promise<void>) | undefined;
};

export function useImportCsv(options: ImportCsvOptions) {
  const {
    organizationSlug,
    dataRoomId,
    activeFilter,
    parentFolderId = null,
    space = "library",
    onSuccess,
  } = options;
  const [isOpen, setIsOpen] = useState(false);

  const openModal = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    isOpen,
    openModal,
    closeModal,
    organizationSlug,
    dataRoomId,
    activeFilter,
    parentFolderId,
    space,
    onSuccess,
  };
}

export type ImportCsv = ReturnType<typeof useImportCsv>;
