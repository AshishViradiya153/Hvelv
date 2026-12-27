"use client";

import { msg } from "@lingui/core/macro";

import {
  FolderPlus,
  ListPlus,
  Trash2,
  Upload,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { trashActionMessages, type TrMsg } from "@/features/folders";
import type { ContentFilter } from "@/lib/constants";

export type SectionRowAction =
  | "rename"
  | "upload-in-section"
  | "create-folder-in-section"
  | "add-section-above"
  | "add-section-below"
  | "delete-permanent"
  | "delete-permanent-disabled";

const sectionActionMessages = {
  rename: msg`Rename`,
  moveToFolder: msg`Move to folder`,
  upload: msg`Upload`,
  createFolder: msg`Create folder`,
  addSection: msg`Add section`,
  addSectionAbove: msg`Add section above`,
  addSectionBelow: msg`Add section below`,
} as const;

const DESTRUCTIVE_HOVER =
  "w-full hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive";

export function buildAddSectionOptions(input: {
  id: string;
  translate: TrMsg;
}): DropdownOption[] {
  const { id, translate } = input;
  return [
    {
      type: "submenu",
      id: `${id}-add-section`,
      label: translate(sectionActionMessages.addSection),
      icon: <ListPlus className="h-4 w-4" />,
      items: [
        {
          value: "add-section-above",
          label: translate(sectionActionMessages.addSectionAbove),
        },
        {
          value: "add-section-below",
          label: translate(sectionActionMessages.addSectionBelow),
        },
      ],
    },
  ];
}

/** Permanent destroy only (no trash/restore). */
function appendDestroyOptions(
  opts: DropdownOption[],
  input: {
    canPermanentDeleteInTrash: boolean;
    translate: TrMsg;
  },
) {
  const { canPermanentDeleteInTrash, translate } = input;
  if (canPermanentDeleteInTrash) {
    opts.push({
      value: "delete-permanent",
      label: translate(trashActionMessages.deletePermanently),
      icon: <Trash2 className="h-4 w-4" />,
      itemVariant: "destructive",
      className: DESTRUCTIVE_HOVER,
    });
    return;
  }
  opts.push({
    value: "delete-permanent-disabled",
    label: translate(trashActionMessages.deletePermanently),
    icon: <Trash2 className="h-4 w-4" />,
    disabled: true,
    tooltip: translate(trashActionMessages.permanentDeleteAdminOnly),
    className: "cursor-not-allowed opacity-50",
  });
}

export function buildSectionRowActions(input: {
  sectionId: string;
  activeFilter: ContentFilter;
  canPermanentDeleteInTrash: boolean;
  translate: TrMsg;
}): DropdownOption[] {
  const { sectionId, activeFilter, canPermanentDeleteInTrash, translate } =
    input;

  if (activeFilter === "deleted") {
    const opts: DropdownOption[] = [];
    appendDestroyOptions(opts, {
      canPermanentDeleteInTrash,
      translate,
    });
    return opts;
  }

  const opts: DropdownOption[] = [
    {
      value: "rename",
      label: translate(sectionActionMessages.rename),
      icon: <EditIcon className="h-4 w-4" />,
    },
    {
      value: "upload-in-section",
      label: translate(sectionActionMessages.upload),
      icon: <Upload className="h-4 w-4" />,
    },
    {
      value: "create-folder-in-section",
      label: translate(sectionActionMessages.createFolder),
      icon: <FolderPlus className="h-4 w-4" />,
    },
    ...buildAddSectionOptions({ id: sectionId, translate }),
    { type: "separator", id: `${sectionId}-sec-s1` },
  ];
  appendDestroyOptions(opts, {
    canPermanentDeleteInTrash,
    translate,
  });
  return opts;
}
