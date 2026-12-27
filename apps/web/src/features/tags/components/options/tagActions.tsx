"use client";

import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";

export type TagRowAction = "edit" | "delete";

const tagActionMessages = {
  edit: msg`Edit`,
  delete: msg`Delete`,
} as const;

export type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";

export function buildRowActions(translate: TrMsg): DropdownOption[] {
  return [
    {
      value: "edit",
      label: translate(tagActionMessages.edit),
      icon: <EditIcon className="h-4 w-4" />,
    },
    {
      value: "delete",
      label: translate(tagActionMessages.delete),
      icon: <Trash2 className="h-4 w-4" />,
      itemVariant: "destructive",
      className:
        "hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive",
    },
  ];
}
