/** Gate for room-scoped document seeds. */
export function canSeedRoomDocumentDetail(params: {
  hasRoom: boolean;
  hasOrganization: boolean;
  userId: string | null | undefined;
  documentAccessible: boolean;
  activeInRoom: boolean;
}): boolean {
  return Boolean(
    params.hasRoom &&
    params.hasOrganization &&
    params.userId &&
    params.documentAccessible &&
    params.activeInRoom,
  );
}
