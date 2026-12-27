"use client";

import { msg } from "@lingui/core/macro";

import {
  ArrowRightLeft,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  FolderInput,
  Link2,
  Tags,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { lockIcon, upgradePlanMsg } from "@/features/billing";
import { buildAddSectionOptions } from "@/features/content";
import type { DocumentsTableRow } from "@/features/documents/components/manager/components/DocumentsTable/useDocumentsTable";
// Deep imports break the content/folders barrel cycle at module init.
import {
  appendActiveTrashOptions,
  buildDeletedRowOptions,
  rowActionMessages,
  trashActionMessages,
  type TrMsg,
} from "@/features/folders";
import type { ContentFilter } from "@/lib/constants";

export type { TrMsg } from "@/features/folders";

const documentActionMessages = {
  agreementDeleteTooltip: msg`Agreements cannot be deleted from here. Please archive them from the Agreements section first, then delete from the Archived tab.`,
  agreementTrashTooltip: msg`Agreements cannot be deleted from here. Please archive them from the Agreements section first.`,
  rename: msg`Rename`,
  moveToFolder: msg`Move to folder`,
  moveToLibrary: msg`Move to All Documents`,
  moveToPersonal: msg`Move to Personal Documents`,
  assignTags: rowActionMessages.assignTags,
  addToAnotherDataroom: msg`Add to another dataroom`,
  moveToAnotherDataroom: msg`Move to another dataroom`,
  download: msg`Download`,
  addToDataroom: msg`Add to dataroom`,
  moveToDataroom: msg`Move to dataroom`,
  dataroomsUpgrade: (plan: string) => msg`Upgrade to ${plan} to use datarooms.`,
  hideFromLibrary: msg`Hide from All Documents`,
  showInLibrary: msg`Show in All Documents`,
  createLink: msg`Create link`,
  createDataroomLink: msg`Create dataroom link`,
  addVersion: msg`Add version`,
} as const;

function hasActiveRoomJunction(document: DocumentsTableRow): boolean {
  if ("datarooms" in document) {
    return document.datarooms.length > 0;
  }
  return true;
}

function appendVisibilityOptions(
  opts: DropdownOption[],
  input: { document: DocumentsTableRow; translate: TrMsg },
) {
  const { document, translate } = input;
  if (!hasActiveRoomJunction(document)) return;

  if (document.libraryVisible) {
    opts.push({
      value: "hide-from-library",
      label: translate(documentActionMessages.hideFromLibrary),
      icon: <EyeOff className="h-4 w-4" />,
    });
    return;
  }

  opts.push({
    value: "show-in-library",
    label: translate(documentActionMessages.showInLibrary),
    icon: <Eye className="h-4 w-4" />,
  });
}

function appendActiveDeleteOptions(
  opts: DropdownOption[],
  input: {
    document: DocumentsTableRow;
    canPermanentDeleteInTrash: boolean;
    hasTrashRecovery: boolean;
    translate: TrMsg;
  },
) {
  const { document, canPermanentDeleteInTrash, hasTrashRecovery, translate } =
    input;

  if ("isAgreement" in document && document.isAgreement) {
    opts.push({
      value: "trash-disabled",
      label: translate(trashActionMessages.moveToTrash),
      icon: <Trash2 className="h-4 w-4" />,
      disabled: true,
      tooltip: translate(documentActionMessages.agreementTrashTooltip),
      className: "cursor-not-allowed opacity-50",
    });
    return;
  }

  appendActiveTrashOptions(opts, {
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    translate,
  });
}

export function buildRowActions(input: {
  document: DocumentsTableRow;
  activeFilter: ContentFilter;
  isDataroom: boolean;
  space?: "library" | "personal" | undefined;
  canPermanentDeleteInTrash: boolean;
  hasTrashRecovery: boolean;
  hasDatarooms: boolean;
  /** Host renders the share sheet (options hide otherwise). */
  canCreateLink?: boolean | undefined;
  /** Host renders the add-version upload (options hide otherwise). */
  canAddVersion?: boolean | undefined;
  translate: TrMsg;
}): DropdownOption[] {
  const {
    document,
    activeFilter,
    isDataroom,
    space = "library",
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    hasDatarooms,
    canCreateLink = false,
    canAddVersion = false,
    translate,
  } = input;

  const shareOptions: DropdownOption[] = [
    ...(canCreateLink
      ? [
          {
            value: "create-link",
            label: translate(
              isDataroom
                ? documentActionMessages.createDataroomLink
                : documentActionMessages.createLink,
            ),
            icon: <Link2 className="h-4 w-4" />,
          } satisfies DropdownOption,
        ]
      : []),
    ...(canAddVersion
      ? [
          {
            value: "add-version",
            label: translate(documentActionMessages.addVersion),
            icon: <FilePlus className="h-4 w-4" />,
          } satisfies DropdownOption,
        ]
      : []),
  ];

  const roomsTip = hasDatarooms
    ? undefined
    : translate(
        documentActionMessages.dataroomsUpgrade(
          translate(upgradePlanMsg("datarooms")),
        ),
      );

  if (activeFilter === "deleted") {
    const isAgreement = "isAgreement" in document && document.isAgreement;
    return buildDeletedRowOptions({
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      translate,
      separatorId: `${document.id}-${isDataroom ? "dr-" : ""}del-s1`,
      permanentDelete: isAgreement
        ? {
            value: "delete-permanent-disabled",
            label: translate(trashActionMessages.deletePermanently),
            icon: <Trash2 className="h-4 w-4" />,
            disabled: true,
            tooltip: translate(documentActionMessages.agreementDeleteTooltip),
            className: "cursor-not-allowed opacity-50",
          }
        : undefined,
    });
  }

  if (space === "personal") {
    const opts: DropdownOption[] = [
      {
        value: "rename",
        label: translate(documentActionMessages.rename),
        icon: <EditIcon className="h-4 w-4" />,
      },
      {
        value: "move",
        label: translate(documentActionMessages.moveToFolder),
        icon: <FolderInput className="h-4 w-4" />,
      },
      {
        value: "move-to-space",
        label: translate(documentActionMessages.moveToLibrary),
        icon: <ArrowRightLeft className="h-4 w-4" />,
      },
      {
        value: "assign-tags",
        label: translate(documentActionMessages.assignTags),
        icon: <Tags className="h-4 w-4" />,
      },
      ...shareOptions,
      {
        value: "download",
        label: translate(documentActionMessages.download),
        icon: <Download className="h-4 w-4" />,
      },
      { type: "separator", id: `${document.id}-personal-s1` },
    ];
    appendActiveDeleteOptions(opts, {
      document,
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
        label: translate(documentActionMessages.rename),
        icon: <EditIcon className="h-4 w-4" />,
      },
      ...buildAddSectionOptions({ id: document.id, translate }),
      {
        value: "move",
        label: translate(documentActionMessages.moveToFolder),
        icon: <FolderInput className="h-4 w-4" />,
      },
      {
        value: "assign-tags",
        label: translate(documentActionMessages.assignTags),
        icon: <Tags className="h-4 w-4" />,
      },
      {
        value: "copy-to-other-dataroom",
        label: translate(documentActionMessages.addToAnotherDataroom),
        icon: lockIcon(!hasDatarooms, <Copy className="h-4 w-4" />),
        tooltip: roomsTip,
      },
      {
        value: "move-to-other-dataroom",
        label: translate(documentActionMessages.moveToAnotherDataroom),
        icon: lockIcon(!hasDatarooms, <ArrowRightLeft className="h-4 w-4" />),
        tooltip: roomsTip,
      },
      ...shareOptions,
      {
        value: "download",
        label: translate(documentActionMessages.download),
        icon: <Download className="h-4 w-4" />,
      },
    ];
    appendVisibilityOptions(opts, { document, translate });
    opts.push({ type: "separator", id: `${document.id}-dr-s1` });
    appendActiveDeleteOptions(opts, {
      document,
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      translate,
    });
    return opts;
  }

  const opts: DropdownOption[] = [
    {
      value: "rename",
      label: translate(documentActionMessages.rename),
      icon: <EditIcon className="h-4 w-4" />,
    },
  ];
  opts.push(
    {
      value: "add-dataroom",
      label: translate(documentActionMessages.addToDataroom),
      icon: lockIcon(!hasDatarooms, <Database className="h-4 w-4" />),
      tooltip: roomsTip,
    },
    {
      value: "move-dataroom",
      label: translate(documentActionMessages.moveToDataroom),
      icon: lockIcon(!hasDatarooms, <ArrowRightLeft className="h-4 w-4" />),
      tooltip: roomsTip,
    },
    {
      value: "move",
      label: translate(documentActionMessages.moveToFolder),
      icon: <FolderInput className="h-4 w-4" />,
    },
    {
      value: "move-to-space",
      label: translate(documentActionMessages.moveToPersonal),
      icon: <ArrowRightLeft className="h-4 w-4" />,
    },
    {
      value: "assign-tags",
      label: translate(documentActionMessages.assignTags),
      icon: <Tags className="h-4 w-4" />,
    },
    ...shareOptions,
    {
      value: "download",
      label: translate(documentActionMessages.download),
      icon: <Download className="h-4 w-4" />,
    },
  );
  appendVisibilityOptions(opts, { document, translate });
  opts.push({ type: "separator", id: `${document.id}-org-s2` });
  appendActiveDeleteOptions(opts, {
    document,
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    translate,
  });
  return opts;
}
