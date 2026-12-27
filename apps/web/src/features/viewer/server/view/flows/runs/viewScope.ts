export type ViewScope = {
  viewDataRoomId: string | undefined;
  viewType: "DATAROOM_VIEW" | "DOCUMENT_VIEW";
};

/** A collect link's `requestDataRoomId` is an upload destination, never a room visit. */
export function viewScopeForLink(input: {
  linkType: string;
  requestDataRoomId?: string | null | undefined;
  linkDataRoomId?: string | null | undefined;
  documentId?: string | null | undefined;
}): ViewScope {
  const isCollectLink = input.linkType === "FILE_REQUEST_LINK";
  const viewDataRoomId = isCollectLink
    ? undefined
    : input.requestDataRoomId || input.linkDataRoomId || undefined;
  const viewType =
    !isCollectLink &&
    ((input.requestDataRoomId && input.documentId) ||
      (input.linkDataRoomId && !input.documentId))
      ? "DATAROOM_VIEW"
      : "DOCUMENT_VIEW";
  return { viewDataRoomId, viewType };
}
