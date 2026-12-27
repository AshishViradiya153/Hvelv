"use client";

import { useState } from "react";

import type { TreeFolder } from "@/features/content/server";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";

export type FolderTarget = LibraryFolder | RoomFolder | TreeFolder;

export function isTreeFolder(folder: FolderTarget): folder is TreeFolder {
  return "hasChildren" in folder && !("subtreeCounts" in folder);
}

export interface FolderSelection {
  documents: Array<{ id: string; name: string }>;
  folders: Array<{
    id: string;
    name: string;
    documentsCount?: number | undefined;
    foldersCount?: number | undefined;
  }>;
}

const EMPTY_SELECTION: FolderSelection = { documents: [], folders: [] };

export function useFolderDialogs() {
  const [isRenameOpen, setRenameOpen] = useState(false);
  const [folderToRename, setFolderToRename] = useState<FolderTarget | null>(
    null,
  );
  const [folderToCreateIn, setFolderToCreateIn] = useState<TreeFolder | null>(
    null,
  );
  const [createIntoSectionId, setCreateIntoSectionId] = useState<string | null>(
    null,
  );
  const [createInTableFolder, setCreateInTableFolder] =
    useState<FolderTarget | null>(null);
  const [uploadTargetFolder, setUploadTargetFolder] =
    useState<FolderTarget | null>(null);
  const [isAddRoomOpen, setAddRoomOpen] = useState(false);
  const [addToRoomMode, setAddToRoomMode] = useState<"add" | "move">("add");
  const [isTransferRoomOpen, setTransferRoomOpen] = useState(false);
  const [transferToOtherMode, setTransferToOtherMode] = useState<
    "copy" | "move"
  >("copy");
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [sourceFolder, setSourceFolder] = useState<FolderTarget | null>(null);
  const [selectedItems, setSelectedItems] =
    useState<FolderSelection>(EMPTY_SELECTION);

  return {
    isRenameOpen,
    setRenameOpen,
    folderToRename,
    setFolderToRename,
    folderToCreateIn,
    setFolderToCreateIn,
    createIntoSectionId,
    setCreateIntoSectionId,
    createInTableFolder,
    setCreateInTableFolder,
    uploadTargetFolder,
    setUploadTargetFolder,
    isAddRoomOpen,
    setAddRoomOpen,
    addToRoomMode,
    setAddToRoomMode,
    isTransferRoomOpen,
    setTransferRoomOpen,
    transferToOtherMode,
    setTransferToOtherMode,
    createRoomOpen,
    setCreateRoomOpen,
    sourceFolder,
    setSourceFolder,
    selectedItems,
    setSelectedItems,
  };
}
