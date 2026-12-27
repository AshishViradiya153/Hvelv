"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { LockerIcon } from "@hvelv/ui/components/icons";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import type { PermsRoom } from "@/features/sharing/shared/permissions/permsTypes";

interface RoomSelectProps {
  datarooms: PermsRoom[];
  value: string | null;
  onValueChange: (dataroomId: string) => void;
  disabled?: boolean | undefined;
}

export function RoomSelect({
  datarooms,
  value,
  onValueChange,
  disabled = false,
}: RoomSelectProps) {
  const { t } = useLingui();

  const selectedDataroom = useMemo(
    () => datarooms.find((d) => d.id === value),
    [datarooms, value],
  );

  const options = useMemo(
    (): DropdownOption[] =>
      datarooms.map((dataroom) => ({
        value: dataroom.id,
        label: dataroom.name,
        icon: <LockerIcon className="h-4 w-4 shrink-0" />,
      })),
    [datarooms],
  );

  return (
    <DropdownSelect
      value={value}
      placeholder={t`Select a dataroom`}
      options={options}
      disabled={disabled}
      showSearch={datarooms.length > 10}
      showChevron={!disabled}
      contentAlign="end"
      menuLabel={t`Datarooms`}
      searchPlaceholder={t`Search datarooms…`}
      triggerClassName="h-8 min-w-[10rem] max-w-[14rem] shrink-0 border bg-background shadow-xs hover:bg-muted/50"
      renderTrigger={({ placeholder }) => (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <LockerIcon className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate text-sm">
            {selectedDataroom?.name ?? placeholder}
          </span>
        </div>
      )}
      onValueChange={(dataroomId) => {
        if (dataroomId) onValueChange(dataroomId);
      }}
    />
  );
}
