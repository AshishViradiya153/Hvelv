import "server-only";

export {
  moveFolderCore,
  trashFolderTreeCore,
  restoreFolderTreeCore,
  type FolderError,
} from "./folderCrud";

export { expandFolderPrefixes } from "./bulk/bulkFolderPaths";
export { findFoldersByPath } from "./paths/createFolderPaths";
export { allocateNameSlots } from "./paths/folderPathSlots";
export {
  ensurePersonalFolder,
  getOrCreateFolderFromPath,
} from "./paths/getOrCreateFolder";
export { getOrCreateRoomFolder } from "./paths/getOrCreateRoomFolder";

export { createFolderV1 } from "./api-v1/create";
export { deleteFolderV1 } from "./api-v1/delete";
export { getFolderV1 } from "./api-v1/detail";
export { listFoldersV1 } from "./api-v1/list";
export { restoreFolderV1 } from "./api-v1/restore";

export { updateFolderV1 } from "./api-v1/update";

export * as folders from "./folders.service";
