import type { ContentScope } from "@/features/content/shared/folder/scope.ts";

interface ContentDialogFolder {
  id: string;
  name: string;
  nodeId?: string | undefined;
  documentsCount?: number | undefined;
  foldersCount?: number | undefined;
}

export interface ContentDialogItems {
  documents?:
    | Array<{ id: string; name: string; nodeId?: string | undefined }>
    | undefined;
  folders?: ContentDialogFolder[] | undefined;
  sections?:
    | Array<{ id: string; name: string; nodeId?: string | undefined }>
    | undefined;
  exports?: Array<{ id: string; name: string }> | undefined;
}

export interface LinkedRoomsMessage {
  title: string;
  description: string;
  datarooms: Array<{ id: string; name: string }>;
}

type ConfirmResult = { success: boolean; error?: string | undefined };

interface ContentDialogBase {
  items: ContentDialogItems;
  isDataroom?: boolean | undefined;
  onConfirm: (
    items: ContentDialogItems,
    targetFolderId?: string | null,
  ) => Promise<ConfirmResult>;
  onSuccess?: ((items: ContentDialogItems) => void | Promise<void>) | undefined;
  onClose?: (() => void) | undefined;
}

interface MoveDialogRequest extends ContentDialogBase {
  kind: "move";
  scope: ContentScope;
  excludeFolderIds?: string[] | undefined;
}

interface DestructiveDialogRequest extends ContentDialogBase {
  kind: "trash" | "restore" | "delete";
}

interface MoveAcrossSpacesRequest extends ContentDialogBase {
  kind: "move-across-spaces";
  toSpace: "library" | "personal";
}

interface LibraryVisibleRequest extends ContentDialogBase {
  kind: "library-visible";
  libraryVisible: boolean;
}

export type ContentDialogRequest =
  | MoveDialogRequest
  | DestructiveDialogRequest
  | MoveAcrossSpacesRequest
  | LibraryVisibleRequest;

export interface ContentDialogsController {
  request: ContentDialogRequest | null;
  isShared: boolean;
  open: (request: ContentDialogRequest) => void;
  /** Narrows the open request's items (partial-failure retry). */
  replaceItems: (items: ContentDialogItems) => void;
  close: () => void;
  linkedRoomsMessage: LinkedRoomsMessage | null;
  openLinkedRooms: (message: LinkedRoomsMessage) => void;
  closeLinkedRooms: () => void;
}
