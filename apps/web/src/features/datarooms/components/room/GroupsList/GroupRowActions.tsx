"use client";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";

interface GroupRowActionsProps {
  options: DropdownOption[];
  onAction: (action: string | null) => void;
}

export function GroupRowActions({ options, onAction }: GroupRowActionsProps) {
  if (options.length === 0) return null;

  return (
    <RowActionsMenu
      stopPropagation={false}
      options={options}
      onAction={onAction}
    />
  );
}
