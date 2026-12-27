"use client";

import { useLingui } from "@lingui/react/macro";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

export interface BrandKitSelectOption {
  id: string;
  name: string;
  isDefault: boolean;
}

/** Brand-kit picker shared by link create/settings/preset forms. */
export function BrandKitSelect({
  value,
  onChange,
  brandKits,
  disabled,
}: {
  /** Current brandKitId; "" means none (workspace default). */
  value: string | undefined;
  onChange: (next: string) => void;
  brandKits: readonly BrandKitSelectOption[];
  disabled?: boolean | undefined;
}) {
  const { t } = useLingui();
  return (
    <DropdownSelect
      value={value || "__none__"}
      placeholder={t`Select a brand kit (optional)`}
      disabled={disabled}
      options={[
        {
          value: "__none__",
          label: t`None (workspace default)`,
        },
        ...(brandKits.length === 0
          ? [
              {
                value: "__empty__",
                label: t`No brand kits yet.`,
                disabled: true,
              },
            ]
          : brandKits.map((kit) => {
              const kitName = kit.name;
              return {
                value: kit.id,
                label: kit.isDefault ? t`${kitName} (Default)` : kitName,
                keywords: [kitName, kit.id],
              };
            })),
      ]}
      onValueChange={(next) =>
        onChange(!next || next === "__none__" ? "" : next)
      }
    />
  );
}
