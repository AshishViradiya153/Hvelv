"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryState } from "nuqs";

import type {
  NewFilePermDoc,
  NewFilePermLink,
} from "@/features/content/components/upload/NewFileLinkPermsSheet";
import { tagIdsParser } from "@/features/content/shared/tables/params/tableNuqs.ts";
import { resolveLibraryVisible } from "@/features/documents";
import { isUuid } from "@/lib/utils/isUuid";

type BatchStateOptions = {
  isOpen: boolean;
  dataRoomId?: string | null | undefined;
  roomOnlyUploads: boolean | null | undefined;
};

export function useUploadModalBatchState({
  isOpen,
  dataRoomId,
  roomOnlyUploads,
}: BatchStateOptions) {
  const [tagIdsParam] = useQueryState("tagId", tagIdsParser);

  const [alsoInLibraryOverride, setAlsoInLibraryOverride] = useState<
    boolean | null
  >(null);
  const alsoInLibrary = dataRoomId
    ? (alsoInLibraryOverride ??
      resolveLibraryVisible(undefined, roomOnlyUploads ?? undefined))
    : (alsoInLibraryOverride ?? false);

  const alsoInLibraryRef = useRef(alsoInLibrary);
  const batchLibraryVisibleRef = useRef<boolean | undefined>(undefined);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) setAlsoInLibraryOverride(null);
  }

  useEffect(() => {
    alsoInLibraryRef.current = alsoInLibrary;
  }, [alsoInLibrary]);

  const setAlsoInLibraryForBatch = useCallback((next: boolean) => {
    setAlsoInLibraryOverride(next);
    alsoInLibraryRef.current = next;
  }, []);

  const [newFilePermsOpen, setNewFilePermsOpen] = useState(false);
  const [pendingPermDocs, setPendingPermDocs] = useState<NewFilePermDoc[]>([]);
  const [newFilePermissionsLinks, setNewFilePermissionsLinks] = useState<
    NewFilePermLink[]
  >([]);

  const activeTagId = useMemo(
    () =>
      (tagIdsParam ?? [])
        .map((raw) => (typeof raw === "string" ? raw.trim() : ""))
        .find(isUuid) ?? null,
    [tagIdsParam],
  );

  return {
    alsoInLibrary,
    setAlsoInLibraryForBatch,
    alsoInLibraryRef,
    batchLibraryVisibleRef,
    newFilePermsOpen,
    setNewFilePermsOpen,
    pendingPermDocs,
    setPendingPermDocs,
    newFilePermissionsLinks,
    setNewFilePermissionsLinks,
    activeTagId,
  };
}
