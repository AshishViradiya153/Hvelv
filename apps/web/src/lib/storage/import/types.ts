export const STORAGE_IMPORT_META_KEY = "customerStorageImport";

export type ImportDestinationMode =
  "library" | "one_room" | "many_rooms" | "existing_room";

export type ImportSelectionEntry =
  { type: "prefix"; key: string } | { type: "object"; key: string };

export type ImportSelection = {
  items: ImportSelectionEntry[];
  scanPrefixes?: string[] | undefined;
};

export type ImportDestination = {
  mode: ImportDestinationMode;
  libraryVisible: boolean;
  roomName?: string | null | undefined;
  existingRoomId?: string | null | undefined;
  manyRoomPrefixes?: string[] | undefined;
  targetFolderId?: string | null | undefined;
};

export type ImportJobStats = {
  listed: number;
  copied: number;
  skipped: number;
  failed: number;
  bytesCopied: number;
  roomsCreated: string[];
  skippedItems: Array<{ key: string; reason: string }>;
  failedItems: Array<{ key: string; error: string }>;
};

export function seedImportStats(): ImportJobStats {
  return {
    listed: 0,
    copied: 0,
    skipped: 0,
    failed: 0,
    bytesCopied: 0,
    roomsCreated: [],
    skippedItems: [],
    failedItems: [],
  };
}

export type CustomerStorageImportV1 = {
  v: 1;
  enabled: true;
  scanPrefixes: string[];
  consentedAt: string;
  consentedByUserId: string;
};
