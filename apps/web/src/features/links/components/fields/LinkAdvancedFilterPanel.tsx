"use client";

import { useCallback, useMemo, useRef, type KeyboardEvent } from "react";
import { useLingui } from "@lingui/react/macro";

import { parseAccessInput } from "@hvelv/shared/lib/accessList";
import {
  AccessListComposer,
  type AccessListComposerHandle,
} from "@hvelv/ui/components/accessListComposer";
import { Button } from "@hvelv/ui/components/button";
import { Check } from "@hvelv/ui/components/icons";

import {
  FilterCheckboxList,
  type FilterCheckboxOption,
} from "@/components/common/filterPopoverCheckboxList";
import { FilterPopoverMenuItem } from "@/components/common/filterPopoverMenu";
import {
  LINK_FILTER_DESCRIPTORS,
  type LinkListFilters,
} from "@/features/content";
import { AccessListValidation } from "@/features/sharing";
import type { LinkAdvancedToken } from "@/lib/constants/linkFilters";

export type LinkAdvancedSubview = "options" | "allowList" | "blockList";

type AdvancedFilterProps = {
  filters: LinkListFilters;
  subview: LinkAdvancedSubview;
  onSubviewChange: (subview: LinkAdvancedSubview) => void;
  draftAccessListQuery: string;
  onAccessQueryChange: (value: string) => void;
  onApplyAccessListQuery: () => void;
  onClearAllAdvanced: () => void;
};

function AccessListFilterEditor({
  label,
  value,
  onValueChange,
  placeholder,
  hint,
  onApply,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  hint: string;
  onApply: () => void;
}) {
  const { t } = useLingui();
  const composerRef = useRef<AccessListComposerHandle>(null);
  const parsed = useMemo(() => parseAccessInput(value), [value]);
  const trimmed = value.trim();
  const applyDisabled =
    trimmed.length > 0 &&
    (parsed.invalid.length > 0 || parsed.valid.length === 0);

  const handleApply = useCallback(() => {
    const committed = composerRef.current?.commitPending() ?? value;
    if (committed !== value) {
      onValueChange(committed);
    }
    onApply();
  }, [onApply, onValueChange, value]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Enter" && !event.shiftKey && !applyDisabled) {
        event.preventDefault();
        handleApply();
      }
    },
    [applyDisabled, handleApply],
  );

  return (
    // Enter-to-apply shortcut wrapper; the controls inside are native inputs/buttons.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="flex min-w-64 flex-col gap-3 border-l p-3"
      onKeyDown={handleKeyDown}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{label}</span>
        <AccessListComposer
          ref={composerRef}
          value={value}
          onChange={onValueChange}
          placeholder={placeholder}
          editorAriaLabel={label}
        />
        {parsed.valid.length > 0 || parsed.invalid.length > 0 ? (
          <AccessListValidation data={parsed} variant="filter" />
        ) : (
          <p className="text-muted-foreground text-xs">{hint}</p>
        )}
      </div>
      <Button
        type="button"
        size="sm"
        onClick={handleApply}
        disabled={applyDisabled}
        icon={<Check className="size-3.5" />}
        text={t`Apply`}
        tooltip={t`Apply filter`}
      />
    </div>
  );
}

export function LinkAdvancedFilterPanel({
  filters,
  subview,
  onSubviewChange,
  draftAccessListQuery,
  onAccessQueryChange,
  onApplyAccessListQuery,
  onClearAllAdvanced,
}: AdvancedFilterProps) {
  const { t } = useLingui();
  const { facets } = filters;

  const advancedOptions = useMemo(
    (): FilterCheckboxOption<LinkAdvancedToken>[] =>
      LINK_FILTER_DESCRIPTORS.map((option) => ({
        value: option.value,
        label: t(option.label),
      })),
    [t],
  );

  const advancedSelected = useMemo(
    () => new Set(facets.advanced.values),
    [facets.advanced.values],
  );

  const clearAllAdvancedDisabled =
    !facets.advanced.isActive &&
    !facets.allowListQuery.isActive &&
    !facets.blockListQuery.isActive;

  const listHint = t`Add emails or domains, then press Enter or Apply`;

  const openAccessListEditor = useCallback(
    (
      nextSubview: "allowList" | "blockList",
      currentValue: string | undefined,
    ) => {
      onAccessQueryChange(currentValue ?? "");
      onSubviewChange(nextSubview);
    },
    [onAccessQueryChange, onSubviewChange],
  );

  if (subview === "allowList") {
    return (
      <AccessListFilterEditor
        label={t`Allow list`}
        value={draftAccessListQuery}
        onValueChange={onAccessQueryChange}
        placeholder={t`user@acme.com or @partner.com`}
        hint={listHint}
        onApply={onApplyAccessListQuery}
      />
    );
  }

  if (subview === "blockList") {
    return (
      <AccessListFilterEditor
        label={t`Block list`}
        value={draftAccessListQuery}
        onValueChange={onAccessQueryChange}
        placeholder={t`spam@bad.com or @blocked.com`}
        hint={listHint}
        onApply={onApplyAccessListQuery}
      />
    );
  }

  return (
    <div className="flex min-w-52 flex-col border-l">
      <div className="flex flex-col gap-0.5 border-b p-1">
        <FilterPopoverMenuItem
          selected={facets.allowListQuery.isActive}
          onClick={() =>
            openAccessListEditor("allowList", facets.allowListQuery.value)
          }
        >
          {t`Allow list`}
        </FilterPopoverMenuItem>
        <FilterPopoverMenuItem
          selected={facets.blockListQuery.isActive}
          onClick={() =>
            openAccessListEditor("blockList", facets.blockListQuery.value)
          }
        >
          {t`Block list`}
        </FilterPopoverMenuItem>
      </div>

      <FilterCheckboxList<LinkAdvancedToken>
        options={advancedOptions}
        selected={advancedSelected}
        onToggle={facets.advanced.toggle}
        onClear={onClearAllAdvanced}
        clearLabel={t`Clear all advanced`}
        clearDisabled={clearAllAdvancedDisabled}
        className="border-l-0"
      />
    </div>
  );
}
