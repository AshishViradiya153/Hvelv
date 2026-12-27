"use client";

import { useLingui } from "@lingui/react/macro";

import { MoreHorizontal } from "@hvelv/ui/components/icons";

import { DropdownSelect, type DropdownOption } from "./DropdownSelect";

const DEFAULT_TRIGGER_CLASSNAME =
  "h-8 w-8 shrink-0 border-0 p-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground";

interface RowActionsMenuProps {
  options: DropdownOption[];
  onAction: (value: string) => void;
  /** Trigger placeholder; defaults to "Row actions". */
  placeholder?: string | undefined;
  /** Menu aria label; defaults to "Actions". Pass null to omit. */
  menuLabel?: string | null | undefined;
  disabled?: boolean | undefined;
  /** Stop trigger clicks from bubbling to row selection (default true). */
  stopPropagation?: boolean | undefined;
  triggerClassName?: string | undefined;
}

/** Kebab row-actions menu shell shared by every table cell: icon trigger,
 * end-aligned menu, no search/chevron. Cells supply options + dispatch. */
export function RowActionsMenu({
  options,
  onAction,
  placeholder,
  menuLabel,
  disabled,
  stopPropagation = true,
  triggerClassName = DEFAULT_TRIGGER_CLASSNAME,
}: RowActionsMenuProps) {
  const { t } = useLingui();
  return (
    <DropdownSelect
      value={null}
      placeholder={placeholder ?? t`Row actions`}
      showSearch={false}
      showChevron={false}
      contentAlign="end"
      {...(menuLabel === null ? {} : { menuLabel: menuLabel ?? t`Actions` })}
      {...(disabled === undefined ? {} : { disabled })}
      {...(stopPropagation
        ? {
            onTriggerClick: (e: { stopPropagation: () => void }) =>
              e.stopPropagation(),
          }
        : {})}
      triggerClassName={triggerClassName}
      renderTrigger={() => <MoreHorizontal className="h-4 w-4" aria-hidden />}
      options={options}
      onValueChange={(value) => {
        if (value) onAction(value);
      }}
    />
  );
}
