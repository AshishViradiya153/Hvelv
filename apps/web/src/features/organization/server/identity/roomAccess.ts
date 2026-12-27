import "server-only";

export type RoomAccessLoad = {
  hasSession: boolean;
  room: unknown;
};

/** `room === null` covers non-owner and no membership; both answer "not found" to avoid leaking slug existence. */
export function roomNotFound(loaded: RoomAccessLoad): boolean {
  if (!loaded.hasSession) return false;
  return !loaded.room;
}
