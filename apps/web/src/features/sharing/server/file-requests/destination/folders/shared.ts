import "server-only";

import { ApiError, DuplicateNameError } from "@/lib/api/errors";

export type FolderListSource = {
  id: string;
  name: string;
  parentId: string | null;
  updatedAt: Date | string | null;
  uploadedByViewerId: string | null;
};

export type FolderTargetRow = {
  id: string;
  name: string;
  parentId: string | null;
  nodeType: string;
  spaceType: string;
  dataRoomId: string | null;
  uploadedByViewerId: string | null;
};

export class ViewerFolderNotEmptyError extends ApiError {
  constructor() {
    super({
      code: "conflict",
      message: "Folder is not empty. Move or delete its files first.",
    });
    this.name = "ViewerFolderNotEmptyError";
  }
}

export class ViewerFolderNotFoundError extends ApiError {
  constructor(message = "Folder not found") {
    super({ code: "not_found", message });
    this.name = "ViewerFolderNotFoundError";
  }
}

export class ViewerFolderConflictError extends DuplicateNameError {
  constructor(name: string) {
    super(`A folder named "${name}" already exists in this location`);
    this.name = "ViewerFolderConflictError";
  }
}
