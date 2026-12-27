"use server";

import {
  createRoomFromFolder as createRoomFromFolderImpl,
  createRoom as createRoomImpl,
} from "./roomCreate";
import {
  archiveRoom as archiveRoomImpl,
  deleteRoom as deleteRoomImpl,
  unarchiveRoom as unarchiveRoomImpl,
} from "./roomDelete";
import { updateRoom as updateRoomImpl } from "./roomUpdate";

export async function createRoom(...args: Parameters<typeof createRoomImpl>) {
  return createRoomImpl(...args);
}
export async function createRoomFromFolder(
  ...args: Parameters<typeof createRoomFromFolderImpl>
) {
  return createRoomFromFolderImpl(...args);
}
export async function updateRoom(...args: Parameters<typeof updateRoomImpl>) {
  return updateRoomImpl(...args);
}
export async function archiveRoom(...args: Parameters<typeof archiveRoomImpl>) {
  return archiveRoomImpl(...args);
}
export async function deleteRoom(...args: Parameters<typeof deleteRoomImpl>) {
  return deleteRoomImpl(...args);
}
export async function unarchiveRoom(
  ...args: Parameters<typeof unarchiveRoomImpl>
) {
  return unarchiveRoomImpl(...args);
}
