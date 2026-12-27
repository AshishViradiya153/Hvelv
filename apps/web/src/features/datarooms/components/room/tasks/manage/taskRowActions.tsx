/* @license Enterprise */

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Eye,
  Trash2,
} from "@hvelv/ui/components/icons";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";

export function taskRowActions(input: {
  translate: TrMsg;
  archivedView?: boolean | undefined;
}): DropdownOption[] {
  const { translate, archivedView = false } = input;

  return [
    {
      value: "open",
      label: translate(msg`Details`),
      icon: <Eye className="h-4 w-4" />,
    },
    archivedView
      ? {
          value: "restore",
          label: translate(msg`Restore`),
          icon: <ArchiveRestore className="h-4 w-4" />,
        }
      : {
          value: "duplicate",
          label: translate(msg`Duplicate`),
          icon: <Copy className="h-4 w-4" />,
        },
    ...(archivedView
      ? []
      : [
          {
            value: "archive",
            label: translate(msg`Archive`),
            icon: <Archive className="h-4 w-4" />,
          } as const,
        ]),
    {
      type: "separator",
      id: "task-actions-separator",
    },
    {
      value: "delete",
      label: translate(msg`Delete`),
      icon: <Trash2 className="h-4 w-4" />,
      destructive: true,
    },
  ];
}
