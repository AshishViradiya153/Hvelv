"use client";

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Archive, Tags } from "@hvelv/ui/components/icons";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
// Deep import avoids the content/folders barrel cycle at module init.
import { rowActionMessages } from "@/features/folders";

const viewerActionMessages = {
  archive: msg`Archive`,
  unarchive: msg`Unarchive`,
} as const;

export function viewerActions(input: {
  isArchived: boolean;
  translate: TrMsg;
}): DropdownOption[] {
  const { isArchived, translate } = input;

  return [
    ...(isArchived
      ? []
      : [
          {
            value: "assign-tags",
            label: translate(rowActionMessages.assignTags),
            icon: <Tags className="h-4 w-4" />,
          } satisfies DropdownOption,
        ]),
    { type: "separator", id: "viewer-actions-sep" },
    {
      value: "archive",
      label: isArchived
        ? translate(viewerActionMessages.unarchive)
        : translate(viewerActionMessages.archive),
      icon: <Archive className="h-4 w-4" />,
    },
  ];
}
