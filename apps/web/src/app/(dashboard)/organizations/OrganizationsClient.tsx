"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { orgPlanLabel } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Building2, Check, Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { SearchPersisted } from "@hvelv/ui/components/searchPersisted";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import { useActiveOrganizationId } from "@/features/auth";
import { usePlanLabels } from "@/features/billing";
import {
  CreateOrgDialog,
  OrgIcon,
  useCreateGate,
  useOrganizations,
  useRoleDisplay,
  useSwitchOrg,
} from "@/features/organization";
import type { OrgSummary } from "@/lib/types/organization";

const CREATE_ORG_SHORTCUT = (
  <KbdGroup>
    <Kbd>O</Kbd>
  </KbdGroup>
);

export function OrganizationsClient() {
  return (
    <Suspense fallback={null}>
      <OrganizationsPageContent />
    </Suspense>
  );
}

function OrganizationsPageContent() {
  const { t } = useLingui();
  const { planLabels, trialPlanLabels, noPlanLabel } = usePlanLabels();
  const getRoleDisplay = useRoleDisplay();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [isCreateOpen, setCreateOpen] = useState(false);
  const { guard, GateDialog, isPending: gateIsPending } = useCreateGate();

  const modalQuery = searchParams.get("modal");

  const handleCreateOrganization = useCallback(() => {
    guard(() => setCreateOpen(true));
  }, [guard]);

  useEffect(() => {
    if (modalQuery !== "open" || gateIsPending) return;
    router.replace("/organizations", { scroll: false });
    handleCreateOrganization();
  }, [modalQuery, router, handleCreateOrganization, gateIsPending]);

  const {
    organizations = [],
    isPending: isOrganizationsPending,
    error: organizationsError,
  } = useOrganizations();

  const { data: activeOrganizationId } = useActiveOrganizationId();
  const { switchOrg, pending } = useSwitchOrg();

  const filteredOrganizations =
    search.length === 0
      ? organizations
      : organizations.filter(
          (org) =>
            org.name.toLowerCase().includes(search.toLowerCase()) ||
            org.slug.toLowerCase().includes(search.toLowerCase()),
        );

  const showSearch = organizations.length > 4 || search.length > 0;

  useKeyboardShortcut("o", handleCreateOrganization, {
    priority: 1,
    enabled: !isCreateOpen && !gateIsPending,
  });

  const handleCloseDialog = () => {
    setCreateOpen(false);
    if (searchParams.get("modal") === "open") {
      router.replace("/organizations", { scroll: false });
    }
  };

  return (
    <>
      <PageLayout
        title={t`Organizations`}
        primaryActions={
          <Button
            icon={<Plus className="h-4 w-4" />}
            text={t`New`}
            onClick={handleCreateOrganization}
            shortcut={CREATE_ORG_SHORTCUT}
            disabled={gateIsPending}
          />
        }
        scaffoldContainerClassName="pt-6"
      >
        <ScaffoldContainer size="small">
          <ScaffoldSection isFullWidth className="flex flex-col gap-y-4 pt-0!">
            {showSearch && (
              <SearchPersisted
                urlParam="search"
                placeholder={t`Search…`}
                onChangeDebounced={setSearch}
                debounceTimeoutMs={300}
              />
            )}

            {isOrganizationsPending ? (
              <div
                aria-busy={true}
                className="divide-border border-border divide-y overflow-hidden rounded-lg border"
              >
                <span role="status" className="sr-only">
                  {t`Loading organizations…`}
                </span>
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={`skeleton-${index}`}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <Skeleton className="size-9 shrink-0 rounded-md" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                ))}
              </div>
            ) : organizationsError ? (
              <p className="text-destructive py-12 text-center text-sm">
                <Trans>Couldn’t load organizations</Trans>
              </p>
            ) : filteredOrganizations.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Building2 />
                  </EmptyMedia>
                  <EmptyTitle>
                    {search ? t`No matches` : t`No organizations yet`}
                  </EmptyTitle>
                  <EmptyDescription>
                    {search
                      ? t`Nothing matches "${search}".`
                      : t`Create an organization to get started.`}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  {!search && (
                    <Button
                      icon={<Plus className="h-4 w-4" />}
                      text={t`Create organization`}
                      onClick={handleCreateOrganization}
                      shortcut={CREATE_ORG_SHORTCUT}
                      disabled={gateIsPending}
                    />
                  )}
                </EmptyContent>
              </Empty>
            ) : (
              <ul className="divide-border border-border divide-y overflow-hidden rounded-lg border">
                {filteredOrganizations.map((org: OrgSummary) => {
                  const isActive = activeOrganizationId === org.id;
                  const planLabel = orgPlanLabel(org.subscription, {
                    planLabels,
                    trialPlanLabels,
                    noPlanLabel,
                  });
                  const { label: roleLabel } = getRoleDisplay(org.role);
                  return (
                    <li key={org.id}>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          void switchOrg(org.id, org.slug);
                        }}
                        className={cn(
                          "hover:bg-muted/50 focus-visible:bg-muted/50 flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none focus-visible:ring-0 disabled:opacity-60",
                          isActive && "bg-muted/30",
                        )}
                      >
                        <OrgIcon
                          name={org.name}
                          logo={org.logo}
                          size="sm"
                          active={isActive}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block truncate text-sm font-medium">
                            {org.name}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {org.slug}
                            <span aria-hidden> · </span>
                            {planLabel}
                          </span>
                        </span>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {roleLabel}
                        </span>
                        {isActive && (
                          <Check
                            className="text-foreground size-4 shrink-0"
                            aria-label={t`Active`}
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </ScaffoldSection>
        </ScaffoldContainer>
      </PageLayout>

      <CreateOrgDialog isOpen={isCreateOpen} onClose={handleCloseDialog} />
      {GateDialog}
    </>
  );
}
