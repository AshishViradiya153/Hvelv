"use client";

import { useLingui } from "@lingui/react/macro";

import { MoreHorizontal } from "@hvelv/ui/components/icons";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";

interface TreeRowMenuProps {
  options: DropdownOption[];
  onAction: (action: string) => void;
  actionsLabel?: string | undefined;
  rowActive?: boolean | undefined;
}

export function TreeRowMenu({
  options,
  onAction,
  actionsLabel,
  rowActive = false,
}: TreeRowMenuProps) {
  const { t } = useLingui();
  const placeholder = actionsLabel ?? t`Folder actions`;

  return (
    <DropdownSelect
      value={null}
      placeholder={placeholder}
      showSearch={false}
      showChevron={false}
      contentAlign="end"
      menuLabel={t`Actions`}
      onTriggerClick={(event) => event.stopPropagation()}
      triggerClassName={
        rowActive
          ? "hover:bg-sidebar-accent/70 h-6 w-6 shrink-0 border-0 p-0 opacity-100 shadow-none data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          : "hover:bg-sidebar-accent/70 h-6 w-6 shrink-0 border-0 p-0 opacity-0 shadow-none group-hover:opacity-100 group-hover/menu-item:opacity-100 focus-visible:opacity-100 focus-within:opacity-100 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground data-[state=open]:opacity-100"
      }
      contentClassName="bg-sidebar border-sidebar-border"
      renderTrigger={() => (
        <MoreHorizontal
          className="text-muted-foreground group-hover:text-foreground h-3.5 w-3.5 transition-colors"
          aria-hidden
        />
      )}
      options={options}
      onValueChange={(action) => {
        if (action) {
          onAction(action);
        }
      }}
    />
  );
}
