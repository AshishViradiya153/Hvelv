"use client";

import { useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { CommandInput } from "@hvelv/ui/components/commandInput";
import { DropdownButton } from "@hvelv/ui/components/dropdownButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import {
  Check,
  ChevronLeft,
  ChevronsUpDown,
  Folder,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { folderDisplayLabels, type FolderLabelRow } from "@/features/sharing";

interface FolderPickerMenuProps {
  value: string | null;
  onChange: (id: string | null) => void;
  folders: ReadonlyArray<FolderLabelRow>;
  rootLabel: string;
  searchPlaceholder?: string | undefined;
  disabled?: boolean | undefined;
  ariaLabel: string;
}

export function FolderPickerMenu({
  value,
  onChange,
  folders,
  rootLabel,
  searchPlaceholder,
  disabled,
  ariaLabel,
}: FolderPickerMenuProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [drillId, setDrillId] = useState<string | null>(null);

  const foldersKey = folders
    .map((f) => `${f.id}\u0001${f.name}\u0001${f.parentId ?? ""}`)
    .join("\u0002");
  const [prevFoldersKey, setPrevFoldersKey] = useState(foldersKey);
  if (prevFoldersKey !== foldersKey) {
    setPrevFoldersKey(foldersKey);
    setDrillId(null);
    setQuery("");
  }

  const labels = useMemo(() => folderDisplayLabels(folders), [folders]);

  const childrenOf = useMemo(() => {
    const map = new Map<string | null, FolderLabelRow[]>();
    for (const f of folders) {
      const key = f.parentId ?? null;
      const list = map.get(key);
      if (list) list.push(f);
      else map.set(key, [f]);
    }
    return map;
  }, [folders]);

  const drillFolder = drillId
    ? (folders.find((f) => f.id === drillId) ?? null)
    : null;

  const searchResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    return folders.filter((f) => {
      const label = labels.get(f.id) ?? f.name;
      return (
        label.toLowerCase().includes(needle) ||
        f.name.toLowerCase().includes(needle) ||
        f.id.toLowerCase() === needle
      );
    });
  }, [query, folders, labels]);

  const triggerLabel = value ? (labels.get(value) ?? null) : rootLabel;
  const drillName = drillFolder?.name ?? "";

  const select = (id: string | null) => {
    onChange(id);
    setOpen(false);
    setQuery("");
    setDrillId(null);
  };

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery("");
      }}
    >
      <DropdownMenuTrigger asChild>
        <DropdownButton
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          disabled={disabled}
          className="w-full justify-between"
        >
          <div className="flex min-w-0 items-center gap-2 pl-1.5">
            <Folder className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 truncate text-sm">
              {triggerLabel ?? rootLabel}
            </span>
          </div>
          <ChevronsUpDown className="text-muted-foreground h-3 w-3 shrink-0" />
        </DropdownButton>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        className="flex max-h-72 w-(--radix-dropdown-menu-trigger-width) flex-col overflow-hidden p-0"
      >
        <div className="bg-popover shrink-0 border-b p-1">
          <CommandInput
            placeholder={searchPlaceholder ?? t`Search folders…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t`Search folders`}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-1">
          <DropdownMenuGroup>
            {searchResults ? (
              searchResults.length === 0 ? (
                <div className="text-muted-foreground px-2 py-1.5 text-center text-xs">
                  {t`No results`}
                </div>
              ) : (
                searchResults.map((f) => {
                  const folderLabel = labels.get(f.id) ?? f.name;
                  return (
                    <DropdownMenuItem
                      key={f.id}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1 text-xs"
                      onSelect={() => select(f.id)}
                      aria-label={t`Select: ${folderLabel}`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <Folder className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{folderLabel}</span>
                      </span>
                      {value === f.id && <Check className="h-4 w-4 shrink-0" />}
                    </DropdownMenuItem>
                  );
                })
              )
            ) : (
              <>
                {drillId ? (
                  <>
                    <DropdownMenuItem
                      className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-xs font-medium"
                      onSelect={(e) => {
                        e.preventDefault();
                        setDrillId(drillFolder?.parentId ?? null);
                        setQuery("");
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {t`Back`}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1 text-xs"
                      onSelect={() => drillId && select(drillId)}
                      aria-label={t`Select: ${drillName}`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <Folder className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {drillFolder ? t`Select “${drillName}”` : null}
                        </span>
                      </span>
                      {value === drillId && (
                        <Check className="h-4 w-4 shrink-0" />
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                ) : (
                  <DropdownMenuItem
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1 text-xs"
                    onSelect={() => select(null)}
                    aria-label={t`Select: ${rootLabel}`}
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      <Folder className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{rootLabel}</span>
                    </span>
                    {value === null && <Check className="h-4 w-4 shrink-0" />}
                  </DropdownMenuItem>
                )}

                {(childrenOf.get(drillId) ?? []).map((f) => {
                  const hasKids = childrenOf.has(f.id);
                  const folderName = f.name;
                  return (
                    <DropdownMenuItem
                      key={f.id}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1 text-xs",
                        "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
                      )}
                      onSelect={(e) => {
                        if (hasKids) {
                          e.preventDefault();
                          setDrillId(f.id);
                          setQuery("");
                        } else {
                          select(f.id);
                        }
                      }}
                      aria-label={
                        hasKids
                          ? t`Open: ${folderName}`
                          : t`Select: ${folderName}`
                      }
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <Folder className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {value === f.id && <Check className="h-4 w-4" />}
                        {hasKids && (
                          <ChevronLeft className="h-3 w-3 rotate-180 opacity-40" />
                        )}
                      </span>
                    </DropdownMenuItem>
                  );
                })}
              </>
            )}
          </DropdownMenuGroup>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
