/* @license Enterprise */

/** One storage action at a time; drives consistent loading across all form buttons. */
export type StorageAction =
  "connect" | "disconnect" | "rotate" | "testDraft" | "testSaved";

export type StorageActionState = { pending: StorageAction | null };

export type StorageActionEvent =
  | { type: "start"; action: StorageAction }
  | { type: "finish"; action: StorageAction };

export const initialStorageActionState: StorageActionState = { pending: null };

export function isBusy(state: StorageActionState): boolean {
  return state.pending !== null;
}

export function storageActionReducer(
  state: StorageActionState,
  event: StorageActionEvent,
): StorageActionState {
  if (event.type === "start") {
    return state.pending === null ? { pending: event.action } : state;
  }
  return state.pending === event.action ? { pending: null } : state;
}
