"use client";

import { useCallback, useMemo, useState } from "react";

import {
  invalidateOrgContent,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";

export type AddPageDialogOptions = {
  organizationSlug: string;
  organizationId: string;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
};

export function useAddPageDialog(options: AddPageDialogOptions) {
  const { organizationSlug, organizationId, folderId, dataRoomId } = options;
  const [isOpen, setIsOpen] = useState(false);

  const openModal = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  const onSuccess = useCallback(async () => {
    if (dataRoomId) {
      await invalidateRoomCaches(organizationSlug, dataRoomId);
      return;
    }
    await invalidateOrgContent(organizationSlug);
  }, [organizationSlug, dataRoomId]);

  const dialogProps = useMemo(
    () => ({
      isOpen,
      onClose: closeModal,
      onSuccess,
      dataRoomId,
      folderId,
      organizationSlug,
      organizationId,
    }),
    [
      isOpen,
      closeModal,
      onSuccess,
      dataRoomId,
      folderId,
      organizationSlug,
      organizationId,
    ],
  );

  return {
    isOpen,
    openModal,
    closeModal,
    dialogProps,
  };
}
