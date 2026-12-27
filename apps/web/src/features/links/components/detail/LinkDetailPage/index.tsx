"use client";

import { notFound } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { TableRowsFallback } from "@/components/common/tableRowsFallback";
import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";

import { AnalyticsTabContent } from "./AnalyticsTabContent";
import { InvitationsTabContent } from "./InvitationsTabContent";
import { LinkDetailActions } from "./LinkDetailActions";
import { LinkDetailDialogs } from "./LinkDetailDialogs";
import { LinkDetailHeader } from "./LinkDetailHeader";
import { OverviewTabContent } from "./OverviewTabContent";
import { useLinkDetailPage } from "./useLinkDetailPage";

interface LinkDetailPageProps {
  organizationSlug: string;
  linkId: string;
}

type LinkDetailPageModel = ReturnType<typeof useLinkDetailPage>;

function LinkDetailTabContent({
  page,
  organizationSlug,
  isLoading = false,
}: {
  page: LinkDetailPageModel;
  organizationSlug: string;
  isLoading?: boolean | undefined;
}) {
  const { link, activeTab, organization } = page;

  if (isLoading || !link || !organization) {
    return <TableRowsFallback columnCount={4} />;
  }

  if (activeTab === "analytics") {
    return (
      <AnalyticsTabContent
        organizationSlug={organizationSlug}
        organizationId={organization.id}
        link={link}
      />
    );
  }

  if (activeTab === "invitations") {
    return (
      <InvitationsTabContent
        organizationSlug={organizationSlug}
        organizationId={organization.id}
        organizationName={organization.name}
        link={link}
        readOnly={link.isArchived}
        advGate={page.advGate}
      />
    );
  }

  return (
    <OverviewTabContent
      organizationSlug={organizationSlug}
      organizationId={organization.id}
      link={link}
      refresh={page.refresh}
      advGate={page.advGate}
    />
  );
}

export function LinkDetailPage({
  organizationSlug,
  linkId,
}: LinkDetailPageProps) {
  const { t } = useLingui();
  const page = useLinkDetailPage({ organizationSlug, linkId });

  const isReady = Boolean(page.link && page.organization);
  const isLoading = page.orgIsPending || page.linkIsPending;

  const loadError = page.linkError ?? page.orgError;
  if (loadError) {
    const status = (loadError as { status?: number | undefined }).status;
    if (status === 404) {
      notFound();
    }
    return (
      <PageLayout
        title={t`Link`}
        size="full"
        scaffoldSectionClassName="h-full w-full pt-2 pb-0"
        navigationItems={page.navigationItems}
      >
        <ScaffoldContainer size="full">
          <ScaffoldSection isFullWidth>
            <div className="flex min-h-[40vh] items-center justify-center px-4">
              <span className="text-muted-foreground text-sm">
                <Trans>
                  Could not load this link. Try refreshing the page.
                </Trans>
              </span>
            </div>
          </ScaffoldSection>
        </ScaffoldContainer>
      </PageLayout>
    );
  }

  if (!isLoading && (!page.organization || !page.link)) {
    notFound();
  }

  return (
    <>
      <PageLayout
        title={
          <LinkDetailHeader
            page={page}
            link={page.link ?? undefined}
            isLoading={isLoading}
          />
        }
        primaryActions={
          <LinkDetailActions
            page={page}
            link={page.link ?? undefined}
            isLoading={isLoading}
          />
        }
        size="full"
        scaffoldSectionClassName="h-full w-full pt-2 pb-0"
        navigationItems={page.navigationItems}
      >
        <ScaffoldContainer size="full">
          <ScaffoldSection isFullWidth>
            <LinkDetailTabContent
              page={page}
              organizationSlug={organizationSlug}
              isLoading={isLoading}
            />
          </ScaffoldSection>
        </ScaffoldContainer>
      </PageLayout>
      {isReady ? <LinkDetailDialogs page={page} /> : null}
    </>
  );
}
