"use client";

import type { ReactNode } from "react";
import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  LayoutGrid,
  Maximize2,
  Tags,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type {
  DropdownItemOption,
  DropdownOption,
} from "@/components/common/forms/DropdownSelect";

const documentActionMessages = {
  rename: msg`Rename`,
  assignTags: msg`Assign tags`,
  download: msg`Download`,
  delete: msg`Delete`,
  agreementDeleteTooltip: msg`This agreement is active and cannot be deleted. To archive, go to the Agreements page.`,
  hideFromLibrary: msg`Hide from All Documents`,
  showInLibrary: msg`Show in All Documents`,
  verticalView: msg`Vertical view`,
  horizontalView: msg`Horizontal view`,
  viewable: msg`Viewable`,
  downloadOnly: msg`Download only`,
  makeAgreement: msg`Make agreement`,
} as const;

export function buildDocumentOptions(input: {
  isAgreement: boolean;
  showViewOrientationOption: boolean;
  showDownloadOnlyToggle: boolean;
  showAgreementOption: boolean;
  viewOrientation: "HORIZONTAL" | "VERTICAL";
  downloadOnly: boolean;
  libraryVisible: boolean;
  hasRoomJunction: boolean;
  translate: TrMsg;
}): DropdownOption[] {
  const {
    isAgreement,
    showViewOrientationOption,
    showDownloadOnlyToggle,
    showAgreementOption,
    viewOrientation,
    downloadOnly,
    libraryVisible,
    hasRoomJunction,
    translate,
  } = input;

  if (isAgreement) {
    const opts: DropdownOption[] = [];

    opts.push({
      value: "download",
      label: translate(documentActionMessages.download),
      icon: <FileDown className="h-4 w-4" />,
    });
    opts.push({ type: "separator", id: "doc-actions-sep" });

    opts.push({
      value: "delete-disabled",
      label: translate(documentActionMessages.delete),
      icon: <Trash2 className="h-4 w-4" />,
      disabled: true,
      tooltip: translate(documentActionMessages.agreementDeleteTooltip),
      className: "cursor-not-allowed opacity-50",
    });

    return opts;
  }

  const opts: DropdownOption[] = [
    {
      value: "rename",
      label: translate(documentActionMessages.rename),
      icon: <EditIcon className="h-4 w-4" />,
    },
    {
      value: "assign-tags",
      label: translate(documentActionMessages.assignTags),
      icon: <Tags className="h-4 w-4" />,
    },
    {
      value: "download",
      label: translate(documentActionMessages.download),
      icon: <Download className="h-4 w-4" />,
    },
  ];

  if (hasRoomJunction) {
    opts.push(
      libraryVisible
        ? {
            value: "hide-from-library",
            label: translate(documentActionMessages.hideFromLibrary),
            icon: <EyeOff className="h-4 w-4" />,
          }
        : {
            value: "show-in-library",
            label: translate(documentActionMessages.showInLibrary),
            icon: <Eye className="h-4 w-4" />,
          },
    );
  }

  opts.push({ type: "separator", id: "doc-actions-row-sep" });

  if (showViewOrientationOption) {
    opts.push({
      value: "view-orientation",
      label:
        viewOrientation === "HORIZONTAL"
          ? translate(documentActionMessages.verticalView)
          : translate(documentActionMessages.horizontalView),
      icon:
        viewOrientation === "HORIZONTAL" ? (
          <LayoutGrid className="h-4 w-4" />
        ) : (
          <Maximize2 className="h-4 w-4" />
        ),
    });
  }

  if (showDownloadOnlyToggle) {
    opts.push({
      value: "download-only",
      label: downloadOnly
        ? translate(documentActionMessages.viewable)
        : translate(documentActionMessages.downloadOnly),
      icon: downloadOnly ? (
        <Eye className="h-4 w-4" />
      ) : (
        <FileDown className="h-4 w-4" />
      ),
    });
  }

  if (showAgreementOption) {
    opts.push({
      value: "make-agreement",
      label: translate(documentActionMessages.makeAgreement),
      icon: <FileText className="h-4 w-4" />,
    });
  }

  opts.push(
    { type: "separator", id: "doc-actions-settings-sep" },
    {
      value: "delete",
      label: translate(documentActionMessages.delete),
      icon: <Trash2 className="h-4 w-4" />,
      itemVariant: "destructive",
      className:
        "hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive",
    },
  );

  return opts;
}

export function renderOptionState(
  opt: DropdownItemOption,
  input: {
    viewOrientation: "HORIZONTAL" | "VERTICAL";
    downloadOnly: boolean;
  },
): ReactNode | null {
  if (
    opt.value === "view-orientation" &&
    input.viewOrientation === "VERTICAL"
  ) {
    return <Check className="h-4 w-4" />;
  }

  if (opt.value === "download-only" && input.downloadOnly) {
    return <Check className="h-4 w-4" />;
  }

  return null;
}
