"use client";

import { useCallback, useContext, useMemo, useState } from "react";

import { ContentDialogsContext } from "./context";
import type {
  ContentDialogRequest,
  ContentDialogsController,
  LinkedRoomsMessage,
} from "./types";

function useContentDialogController(
  isShared = false,
): ContentDialogsController {
  const [request, setRequest] = useState<ContentDialogRequest | null>(null);
  const [linkedRoomsMessage, setLinkedRoomsMessage] =
    useState<LinkedRoomsMessage | null>(null);

  const open = useCallback((next: ContentDialogRequest) => {
    setRequest(next);
  }, []);

  const replaceItems = useCallback(
    (items: import("./types").ContentDialogItems) => {
      setRequest((prev) => (prev ? { ...prev, items } : prev));
    },
    [],
  );

  const close = useCallback(() => {
    request?.onClose?.();
    setRequest(null);
  }, [request]);

  const openLinkedRooms = useCallback((message: LinkedRoomsMessage) => {
    setLinkedRoomsMessage(message);
  }, []);

  const closeLinkedRooms = useCallback(() => {
    setLinkedRoomsMessage(null);
  }, []);

  return useMemo(
    () => ({
      request,
      isShared,
      open,
      replaceItems,
      close,
      linkedRoomsMessage,
      openLinkedRooms,
      closeLinkedRooms,
    }),
    [
      request,
      isShared,
      open,
      replaceItems,
      close,
      linkedRoomsMessage,
      openLinkedRooms,
      closeLinkedRooms,
    ],
  );
}

/** Shared controller inside the provider, local one otherwise (tree sidebars own row dialogs). */
export function useContentDialogs(): ContentDialogsController {
  const shared = useContext(ContentDialogsContext);
  const local = useContentDialogController();
  return shared ?? local;
}

export { useContentDialogController };
