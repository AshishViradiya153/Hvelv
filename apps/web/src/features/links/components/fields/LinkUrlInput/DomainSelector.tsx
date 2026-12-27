"use client";

import { useLingui } from "@lingui/react/macro";

import { Globe } from "@hvelv/ui/components/icons";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { PowerIcon, type FeatureLock } from "@/features/billing";

import type { Domain } from "./linkUrlValues";

interface DomainSelectorProps {
  value?: string | null | undefined;
  onValueChange: (value: string) => void;
  appDomainHostname: string;
  defaultAppDomainValue: string;
  addDomainOptionValue: string;
  availableDomains: Domain[];
  onAddDomainClick?: (() => void) | undefined;
  disabled?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export function DomainSelector({
  value,
  onValueChange,
  appDomainHostname,
  defaultAppDomainValue,
  addDomainOptionValue,
  availableDomains,
  onAddDomainClick,
  disabled,
  lock,
}: DomainSelectorProps) {
  const { t } = useLingui();
  const selectValue = value || defaultAppDomainValue;
  const locked = lock?.locked === true;

  const applyDomain = (newValue: string) => {
    if (newValue === addDomainOptionValue) {
      onAddDomainClick?.();
      onValueChange(selectValue);
      return;
    }
    if (
      locked &&
      newValue !== defaultAppDomainValue &&
      newValue !== selectValue
    ) {
      lock.guard(() => onValueChange(newValue));
      return;
    }
    onValueChange(newValue);
  };

  return (
    <div className="bg-muted border-border text-muted-foreground flex min-w-[140px] items-center rounded-l-md text-sm">
      <DropdownSelect
        value={selectValue}
        placeholder={t`Select domain`}
        disabled={disabled}
        triggerClassName="h-8! w-full rounded-none rounded-l-md border-r-0 bg-transparent"
        options={[
          { value: defaultAppDomainValue, label: appDomainHostname },
          ...availableDomains.map((domain) => ({
            value: domain.id,
            label: domain.slug,
            keywords: [domain.slug, domain.id],
            icon: locked ? (
              <PowerIcon className="text-primary size-3.5 shrink-0" />
            ) : undefined,
          })),
          ...(onAddDomainClick
            ? [
                {
                  value: addDomainOptionValue,
                  label: t`Add domain`,
                  icon: locked ? (
                    <PowerIcon className="text-primary size-3.5 shrink-0" />
                  ) : (
                    <Globe className="h-4 w-4 shrink-0" />
                  ),
                },
              ]
            : []),
        ]}
        renderTrigger={({ selected, placeholder }) => (
          <div className="flex min-w-0 items-center gap-2 pl-1.5">
            {locked ? (
              <PowerIcon className="text-primary size-3.5 shrink-0" />
            ) : null}
            <span className="min-w-0 truncate text-sm">
              {selected?.label ?? placeholder}
            </span>
          </div>
        )}
        onValueChange={(newValue) => {
          if (!newValue) return;
          applyDomain(newValue);
        }}
      />
    </div>
  );
}
