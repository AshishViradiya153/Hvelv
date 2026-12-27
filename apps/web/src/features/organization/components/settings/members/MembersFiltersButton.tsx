"use client";

import { useLingui } from "@lingui/react/macro";

import { FilterPopoverButton } from "@/components/common/filterPopoverButton";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import {
  SelectFilterPanel,
  type DateFilterController,
} from "@/features/content";

const PANEL_ROLE = "role";

export function MembersFiltersButton({
  dateFilter,
  roles,
  selectedRoleIds,
  onToggleRole,
  onClearAll,
  disabled = false,
}: {
  dateFilter: DateFilterController;
  roles: Array<{ id: string; label: string }>;
  selectedRoleIds: string[];
  onToggleRole: (role: string) => void;
  onClearAll: () => void;
  disabled?: boolean | undefined;
}) {
  const { t } = useLingui();

  return (
    <FilterPopoverButton
      label={t`Filter members`}
      isFilterActive={dateFilter.isActive || selectedRoleIds.length > 0}
      dateFilter={dateFilter}
      onClearAll={onClearAll}
      disabled={disabled}
      renderItems={({ openPanel }) => (
        <>
          <FilterPopoverMenuItem
            selected={dateFilter.isActive}
            onClick={() => openPanel("date")}
          >
            {t`Joined date`}
          </FilterPopoverMenuItem>
          <FilterPopoverMenuItem
            selected={selectedRoleIds.length > 0}
            onClick={() => openPanel(PANEL_ROLE)}
          >
            {t`Role`}
          </FilterPopoverMenuItem>
        </>
      )}
      renderPanel={({ panel }) =>
        panel === PANEL_ROLE ? (
          <SelectFilterPanel
            multiple
            options={roles.map((role) => ({ id: role.id, name: role.label }))}
            selectedIds={selectedRoleIds}
            onToggle={onToggleRole}
            searchPlaceholder={t`Search roles…`}
            emptyLabel={t`No roles found.`}
          />
        ) : null
      }
    />
  );
}
