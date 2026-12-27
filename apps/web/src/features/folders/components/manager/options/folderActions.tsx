"use client";

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import {
  ArrowRightLeft,
  Copy,
  Database,
  Download,
  FolderInput,
  FolderPlus,
  Link2,
  Plus,
  Tags,
  Upload,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { lockIcon, upgradePlanMsg } from "@/features/billing";
import { buildAddSectionOptions } from "@/features/content";
import type { ContentFilter } from "@/lib/constants";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";

import { rowActionMessages } from "./rowActionMessages";
import {
  appendActiveTrashOptions,
  buildDeletedRowOptions,
} from "./trashRowOptions";

const folderActionMessages = {
  renameFolder: msg`Rename folder`,
  download: msg`Download`,
  moveToFolder: msg`Move to folder`,
  moveToLibrary: msg`Move to All Documents`,
  moveToPersonal: msg`Move to Personal Documents`,
  assignTags: rowActionMessages.assignTags,
  addToAnotherDataroom: msg`Add to another dataroom`,
  moveToAnotherDataroom: msg`Move to another dataroom`,
  addToDataroom: msg`Add to dataroom`,
  moveToDataroom: msg`Move to dataroom`,
  createDataroomFromFolder: msg`Create dataroom from folder`,
  createDataroomLink: msg`Create dataroom link`,
  createFolder: msg`Create folder`,
  uploadHere: msg`Upload here`,
  dataroomsUpgrade: (plan: string) => msg`Upgrade to ${plan} to use datarooms.`,
} as const;

export type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";

export function buildRowActions(input: {
  folder: Pick<LibraryFolder | RoomFolder, "id">;
  activeFilter: ContentFilter;
  isDataroom: boolean;
  space?: "library" | "personal" | undefined;
  canPermanentDeleteInTrash: boolean;
  hasTrashRecovery: boolean;
  hasDatarooms: boolean;
  translate: TrMsg;
}): DropdownOption[] {
  const {
    folder,
    activeFilter,
    isDataroom,
    space = "library",
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    hasDatarooms,
    translate,
  } = input;

  const roomsTip = hasDatarooms
    ? undefined
    : translate(
        folderActionMessages.dataroomsUpgrade(
          translate(upgradePlanMsg("datarooms")),
        ),
      );

  if (activeFilter === "deleted") {
    return buildDeletedRowOptions({
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      translate,
      separatorId: `${folder.id}-${isDataroom ? "dr-" : ""}del-s1`,
    });
  }

  if (space === "personal") {
    const opts: DropdownOption[] = [
      {
        value: "rename",
        label: translate(folderActionMessages.renameFolder),
        icon: <EditIcon className="h-4 w-4" />,
      },
      {
        value: "create-folder",
        label: translate(folderActionMessages.createFolder),
        icon: <Plus className="h-4 w-4" />,
      },
      {
        value: "upload",
        label: translate(folderActionMessages.uploadHere),
        icon: <Upload className="h-4 w-4" />,
      },
      {
        value: "download",
        label: translate(folderActionMessages.download),
        icon: <Download className="h-4 w-4" />,
      },
      {
        value: "create-dataroom",
        label: translate(folderActionMessages.createDataroomFromFolder),
        icon: lockIcon(!hasDatarooms, <FolderPlus className="h-4 w-4" />),
        tooltip: roomsTip,
      },
      {
        value: "move",
        label: translate(folderActionMessages.moveToFolder),
        icon: <FolderInput className="h-4 w-4" />,
      },
      {
        value: "move-to-space",
        label: translate(folderActionMessages.moveToLibrary),
        icon: <ArrowRightLeft className="h-4 w-4" />,
      },
      {
        value: "assign-tags",
        label: translate(folderActionMessages.assignTags),
        icon: <Tags className="h-4 w-4" />,
      },
      { type: "separator", id: `${folder.id}-personal-s1` },
    ];
    appendActiveTrashOptions(opts, {
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      translate,
    });
    return opts;
  }

  if (isDataroom) {
    const opts: DropdownOption[] = [
      {
        value: "rename",
        label: translate(folderActionMessages.renameFolder),
        icon: <EditIcon className="h-4 w-4" />,
      },
      {
        value: "create-folder",
        label: translate(folderActionMessages.createFolder),
        icon: <Plus className="h-4 w-4" />,
      },
      {
        value: "upload",
        label: translate(folderActionMessages.uploadHere),
        icon: <Upload className="h-4 w-4" />,
      },
      ...buildAddSectionOptions({ id: folder.id, translate }),
      {
        value: "download",
        label: translate(folderActionMessages.download),
        icon: <Download className="h-4 w-4" />,
      },
      {
        value: "move",
        label: translate(folderActionMessages.moveToFolder),
        icon: <FolderInput className="h-4 w-4" />,
      },
      {
        value: "assign-tags",
        label: translate(folderActionMessages.assignTags),
        icon: <Tags className="h-4 w-4" />,
      },
      {
        value: "copy-to-other-dataroom",
        label: translate(folderActionMessages.addToAnotherDataroom),
        icon: lockIcon(!hasDatarooms, <Copy className="h-4 w-4" />),
        tooltip: roomsTip,
      },
      {
        value: "move-to-other-dataroom",
        label: translate(folderActionMessages.moveToAnotherDataroom),
        icon: lockIcon(!hasDatarooms, <ArrowRightLeft className="h-4 w-4" />),
        tooltip: roomsTip,
      },
      {
        value: "create-link",
        label: translate(folderActionMessages.createDataroomLink),
        icon: <Link2 className="h-4 w-4" />,
      },
      { type: "separator", id: `${folder.id}-dr-s1` },
    ];
    appendActiveTrashOptions(opts, {
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      translate,
    });
    return opts;
  }

  const opts: DropdownOption[] = [
    {
      value: "rename",
      label: translate(folderActionMessages.renameFolder),
      icon: <EditIcon className="h-4 w-4" />,
    },
    {
      value: "create-folder",
      label: translate(folderActionMessages.createFolder),
      icon: <Plus className="h-4 w-4" />,
    },
    {
      value: "upload",
      label: translate(folderActionMessages.uploadHere),
      icon: <Upload className="h-4 w-4" />,
    },
    {
      value: "download",
      label: translate(folderActionMessages.download),
      icon: <Download className="h-4 w-4" />,
    },
    {
      value: "add-dataroom",
      label: translate(folderActionMessages.addToDataroom),
      icon: lockIcon(!hasDatarooms, <Database className="h-4 w-4" />),
      tooltip: roomsTip,
    },
    {
      value: "move-dataroom",
      label: translate(folderActionMessages.moveToDataroom),
      icon: lockIcon(!hasDatarooms, <ArrowRightLeft className="h-4 w-4" />),
      tooltip: roomsTip,
    },
    {
      value: "create-dataroom",
      label: translate(folderActionMessages.createDataroomFromFolder),
      icon: lockIcon(!hasDatarooms, <FolderPlus className="h-4 w-4" />),
      tooltip: roomsTip,
    },
    {
      value: "move",
      label: translate(folderActionMessages.moveToFolder),
      icon: <FolderInput className="h-4 w-4" />,
    },
    {
      value: "move-to-space",
      label: translate(folderActionMessages.moveToPersonal),
      icon: <ArrowRightLeft className="h-4 w-4" />,
    },
    {
      value: "assign-tags",
      label: translate(folderActionMessages.assignTags),
      icon: <Tags className="h-4 w-4" />,
    },
    { type: "separator", id: `${folder.id}-org-s1` },
  ];
  appendActiveTrashOptions(opts, {
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    translate,
  });
  return opts;
}
