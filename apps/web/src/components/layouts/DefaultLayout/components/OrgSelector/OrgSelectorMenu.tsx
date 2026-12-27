"use client";

import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";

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
  Building2,
  Check,
  ChevronsUpDown,
  Plus,
} from "@hvelv/ui/components/icons";

import { OrgIcon } from "@/features/organization/components/OrgIcon";
import { useSwitchOrg } from "@/features/organization/hooks/org/switcher/useSwitchOrg";
import { useHoverCtx } from "@/hooks/layout/useSidebarHover";
import type { OrgSummary } from "@/lib/types/organization";

interface OrgSelectorMenuProps {
  menuSide: "top" | "bottom";
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filteredOrganizations: OrgSummary[];
  activeOrganizationId: string | null;
  activeSlug: string | null;
  pending: boolean;
  switchOrg: ReturnType<typeof useSwitchOrg>["switchOrg"];
  openCreateOrg: () => void;
  gateIsPending: boolean;
  disabled?: boolean | undefined;
}

export function OrgSelectorMenu({
  menuSide,
  searchQuery,
  onSearchChange,
  filteredOrganizations,
  activeOrganizationId,
  activeSlug,
  pending,
  switchOrg,
  openCreateOrg,
  gateIsPending,
  disabled = false,
}: OrgSelectorMenuProps) {
  const { t } = useLingui();
  const hover = useHoverCtx();

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!hover?.enabled) return;
        if (open) {
          hover.pin();
        } else {
          hover.unpin();
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <DropdownButton
          aria-label={t`Organization options`}
          aria-haspopup="dialog"
          aria-busy={disabled || undefined}
          disabled={disabled}
          className="shrink-0 px-1.5!"
        >
          <div className="text-muted-foreground [&_svg]:h-[14px] [&_svg]:w-[14px]">
            <ChevronsUpDown className="h-[14px] w-[14px]" />
          </div>
        </DropdownButton>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="w-72"
        align="start"
        side={menuSide}
        sideOffset={4}
        aria-label={t`Organization selector`}
      >
        <CommandInput
          placeholder={t`Find organization...`}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label={t`Search organizations`}
        />
        <DropdownMenuSeparator className="mt-0" />
        <DropdownMenuGroup>
          {filteredOrganizations.length === 0 ? (
            <div className="text-muted-foreground px-2 py-1.5 text-center text-xs">
              <Trans>No organizations found</Trans>
            </div>
          ) : (
            filteredOrganizations.map((listOrg) => {
              const organizationName = listOrg.name;
              const isActive =
                (activeOrganizationId
                  ? activeOrganizationId === listOrg.id
                  : false) || listOrg.slug === activeSlug;
              return (
                <DropdownMenuItem
                  key={listOrg.id}
                  disabled={isActive || pending}
                  className="flex cursor-pointer items-center justify-between gap-2 px-2 py-1"
                  aria-label={t`Select organization: ${organizationName}`}
                  onSelect={() => {
                    if (isActive || pending) return;
                    void switchOrg(listOrg.id, listOrg.slug);
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <OrgIcon
                      name={organizationName}
                      logo={listOrg.logo}
                      size="xs"
                    />
                    <span className="truncate text-xs">{listOrg.name}</span>
                  </div>
                  {isActive && <Check className="h-4 w-4" aria-hidden="true" />}
                </DropdownMenuItem>
              );
            })
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          asChild
          className="flex items-center gap-2 px-2 py-1.5"
        >
          <Link href="/organizations" className="cursor-pointer">
            <Building2 className="h-4 w-4" />
            <span className="text-xs">
              <Trans>All Organizations</Trans>
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer px-2 py-1.5"
          onSelect={openCreateOrg}
          disabled={gateIsPending}
          aria-label={t`Create organization`}
        >
          <Plus className="h-4 w-4" />
          <span className="text-xs">
            <Trans>New organization</Trans>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
