"use client";

import { Suspense } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import {
  useDomainsListParams,
  useResetPageBeyondCount,
} from "@/features/content";
import { AddDomainButton } from "@/features/organization/components/settings/domain/AddDomainButton";
import { DomainConnectCallback } from "@/features/organization/components/settings/domain/DomainConnectCallback";
import { DomainsTable } from "@/features/organization/components/settings/domain/DomainsTable";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import useDomains from "@/features/organization/hooks/org/switcher/useDomains";
import { DOMAINS } from "@/lib/i18n/globalTerms";

export function DomainsPageClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();
  const { organization } = useOrg();
  const organizationId = organization?.id;

  const {
    archived,
    setArchived,
    page,
    setPage,
    pageSize,
    sort,
    verified,
    slug,
  } = useDomainsListParams();

  const { domains, pagination, isPending, error, refetch } = useDomains({
    organizationSlug,
    organizationId,
    archived,
    page,
    pageSize,
    sort,
    verified,
    search: slug,
  });

  useResetPageBeyondCount(
    page,
    pagination?.totalPages ?? page,
    setPage,
    undefined,
    {
      enabled: !isPending,
    },
  );

  const handleToggleArchived = (value: string) => {
    setArchived(value === "archived");
  };

  return (
    <PageLayout
      title={DOMAINS}
      subtitle={t`Manage custom ${DOMAINS} for your organization`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        <div className="flex items-center gap-3">
          <SegmentedControl
            type="single"
            value={archived ? "archived" : "active"}
            onValueChange={handleToggleArchived}
          >
            <SegmentedControlItem
              value="active"
              aria-label={t`Active ${DOMAINS}`}
            >
              <Trans>Active</Trans>
            </SegmentedControlItem>
            <SegmentedControlItem
              value="archived"
              aria-label={t`Archived ${DOMAINS}`}
            >
              <Trans>Archived</Trans>
            </SegmentedControlItem>
          </SegmentedControl>
          <AddDomainButton
            organizationSlug={organizationSlug}
            onSuccess={refetch}
          />
        </div>
      }
    >
      <Suspense fallback={null}>
        <DomainConnectCallback onComplete={refetch} />
      </Suspense>
      <ScaffoldContainer size="small">
        {error ? (
          <div className="border-border bg-muted/50 rounded-md border px-4 py-8 text-center text-sm">
            <p className="text-foreground font-medium">
              <Trans>Couldn&apos;t load {DOMAINS}.</Trans>
            </p>
            <p className="text-muted-foreground mt-1">
              <Trans>Check your connection and try again.</Trans>
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => refetch()}
              text={t`Retry`}
            />
          </div>
        ) : (
          <DomainsTable
            domains={domains}
            pageCount={pagination?.totalPages ?? 1}
            organizationSlug={organizationSlug}
            isArchived={archived}
            onMutate={refetch}
            isLoading={isPending && domains.length === 0}
          />
        )}
      </ScaffoldContainer>
    </PageLayout>
  );
}
