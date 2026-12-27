"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

import type { useAsyncGeneration } from "./useAsyncGeneration";

type LinkSheetMode = "create" | "edit" | "duplicate";
type AsyncGen = ReturnType<typeof useAsyncGeneration>;

type CreateLinkSheetOpenOptions = {
  isOpen: boolean;
  mode: LinkSheetMode;
  linkId?: string | undefined;
  asyncGen: AsyncGen;
  onCreateOpenSync: () => void;
  onCreateOpenAsync: () => void;
  onEditOpen: (linkId: string, mode: "edit" | "duplicate") => void;
  onSheetClose: () => void;
};

export function useCreateLinkSheetOpen({
  isOpen,
  mode,
  linkId,
  asyncGen,
  onCreateOpenSync,
  onCreateOpenAsync,
  onEditOpen,
  onSheetClose,
}: CreateLinkSheetOpenOptions) {
  const prevOpenRef = useRef(false);
  const createGenRef = useRef(0);
  const pendingCreateAsyncRef = useRef(false);

  const onCreateOpenSyncEvent = useEffectEvent(onCreateOpenSync);
  const onCreateOpenAsyncEvent = useEffectEvent(onCreateOpenAsync);
  const onEditOpenEvent = useEffectEvent(onEditOpen);
  const onSheetCloseEvent = useEffectEvent(onSheetClose);

  useLayoutEffect(() => {
    if (!isOpen) {
      prevOpenRef.current = false;
      return;
    }
    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;
    if (justOpened && mode === "create") {
      createGenRef.current += 1;
      pendingCreateAsyncRef.current = true;
      onCreateOpenSyncEvent();
    }
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) {
      pendingCreateAsyncRef.current = false;
      asyncGen.invalidate();
      onSheetCloseEvent();
      return;
    }

    if (mode === "create" && pendingCreateAsyncRef.current) {
      pendingCreateAsyncRef.current = false;
      const gen = createGenRef.current;
      void Promise.resolve().then(() => {
        if (gen !== createGenRef.current) return;
        onCreateOpenAsyncEvent();
      });
      return;
    }

    if ((mode === "edit" || mode === "duplicate") && linkId) {
      const gen = asyncGen.next();
      void Promise.resolve().then(() => {
        if (!asyncGen.isCurrent(gen)) return;
        onEditOpenEvent(linkId, mode);
      });
      return () => {
        asyncGen.invalidate();
      };
    }
    return undefined;
  }, [isOpen, mode, linkId, asyncGen]);
}
