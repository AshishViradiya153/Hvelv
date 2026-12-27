"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { AlertCircle } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { CreateOrgDialog } from "@/features/organization/components/CreateOrgDialog";
import {
  ORG_BRAND_ICON_SIZE,
  OrgBrandLockup,
} from "@/features/organization/components/OrgBrandLockup";
import { OrgIcon } from "@/features/organization/components/OrgIcon";

import { OrgSelectorMenu } from "./OrgSelectorMenu";
import { useOrgSelector } from "./useOrgSelector";

interface OrgSelectorProps {
  className?: string | undefined;
  isCollapsed?: boolean | undefined;
  menuSide?: "top" | "bottom" | undefined;
  showOrgSummary?: boolean | undefined;
  showMenu?: boolean | undefined;
}

export function OrgSelector({
  className,
  isCollapsed = false,
  menuSide = "bottom",
  showOrgSummary = true,
  showMenu = true,
}: OrgSelectorProps = {}) {
  const { t } = useLingui();
  const {
    org,
    displayOrg,
    planLabel,
    loading,
    organizationsError,
    filteredOrganizations,
    searchQuery,
    setSearchQuery,
    pending,
    switchOrg,
    openCreateOrg,
    gateIsPending,
    GateDialog,
    isCreateOrgOpen,
    closeCreateOrgDialog,
    handleRetry,
  } = useOrgSelector();

  const orgMenu = showMenu ? (
    <OrgSelectorMenu
      menuSide={menuSide}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      filteredOrganizations={filteredOrganizations}
      activeOrganizationId={org?.id ?? null}
      activeSlug={org?.slug ?? displayOrg?.slug ?? null}
      pending={pending}
      switchOrg={switchOrg}
      openCreateOrg={openCreateOrg}
      gateIsPending={gateIsPending}
      disabled={loading}
    />
  ) : null;

  const dialogs = showMenu ? (
    <>
      <CreateOrgDialog
        isOpen={isCreateOrgOpen}
        onClose={closeCreateOrgDialog}
      />
      {GateDialog}
    </>
  ) : null;

  if (loading) {
    if (!showOrgSummary) {
      return showMenu ? (
        <>
          {orgMenu}
          {dialogs}
        </>
      ) : null;
    }
    return (
      <div className={`flex items-center gap-2 ${className || ""}`}>
        <Skeleton className="h-4 w-4 rounded-sm" />
        <Skeleton className="h-4 w-24" />
        {showMenu ? orgMenu : null}
      </div>
    );
  }

  if (organizationsError && !displayOrg) {
    if (!showOrgSummary) {
      return showMenu ? (
        <>
          {orgMenu}
          {dialogs}
        </>
      ) : null;
    }
    return (
      <div className={`flex items-center gap-2 ${className || ""}`}>
        <AlertCircle className="text-destructive h-4 w-4" />
        <span className="text-destructive text-sm">
          <Trans>Failed to load</Trans>
        </span>
        <Button
          variant="ghost"
          onClick={handleRetry}
          className="h-auto p-1 text-xs"
          text={t`Retry`}
        />
      </div>
    );
  }

  if (!displayOrg) {
    if (!showOrgSummary) {
      return showMenu ? (
        <>
          {orgMenu}
          {dialogs}
        </>
      ) : null;
    }
    return (
      <>
        <div className={`flex items-center gap-2 ${className || ""}`}>
          <span className="text-muted-foreground text-sm">
            <Trans>No organizations</Trans>
          </span>
          {showMenu ? (
            <Button
              variant="ghost"
              className="h-auto p-1 text-xs"
              text={t`Create`}
              onClick={openCreateOrg}
              disabled={gateIsPending}
            />
          ) : null}
        </div>
        {dialogs}
      </>
    );
  }

  if (!showOrgSummary && showMenu) {
    if (isCollapsed) return null;
    return (
      <>
        {orgMenu}
        {dialogs}
      </>
    );
  }

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className || ""}`}>
      {showOrgSummary ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <OrgIcon
                  name={displayOrg.name}
                  logo={displayOrg.logo}
                  size={ORG_BRAND_ICON_SIZE}
                />
              </TooltipTrigger>
              <TooltipContent side="right" align="center">
                <div className="flex flex-col gap-0.5">
                  <p className="font-medium">{displayOrg.name}</p>
                  {planLabel ? (
                    <p className="text-muted-foreground text-xs leading-tight">
                      {planLabel}
                    </p>
                  ) : null}
                </div>
              </TooltipContent>
            </Tooltip>
          ) : (
            <OrgBrandLockup
              name={displayOrg.name}
              logo={displayOrg.logo}
              size={ORG_BRAND_ICON_SIZE}
              subtitle={planLabel}
              nameHref={`/organization/${displayOrg.slug}`}
              className="min-w-0 flex-1"
            />
          )}
        </div>
      ) : null}

      {!isCollapsed && showMenu ? orgMenu : null}
      {dialogs}
    </div>
  );
}
