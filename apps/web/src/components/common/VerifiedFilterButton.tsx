"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ContentFilterIcon } from "@hvelv/ui/components/icons/ContentFilterIcon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";

import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import type { VerifiedFilter } from "@/features/content/hooks/filters/viewers/useVerifiedFilter";

export function VerifiedFilterButton({ filter }: { filter: VerifiedFilter }) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);

  const handleToggle = useCallback(() => {
    filter.toggle();
    setOpen(false);
  }, [filter]);

  const handleClear = useCallback(() => {
    filter.clear();
    setOpen(false);
  }, [filter]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={filter.isActive ? "border-primary" : "border-dashed"}
          aria-label={t`Filter visits`}
          tooltip={t`Filter visits`}
          icon={<ContentFilterIcon className="h-4 w-4" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <FilterPopoverMenuColumn>
          <FilterPopoverMenuItem
            selected={filter.isActive}
            onClick={handleToggle}
          >
            {t`Verified viewer`}
          </FilterPopoverMenuItem>
          {filter.isActive ? (
            <FilterPopoverMenuItem muted onClick={handleClear}>
              {t`Clear`}
            </FilterPopoverMenuItem>
          ) : null}
        </FilterPopoverMenuColumn>
      </PopoverContent>
    </Popover>
  );
}
