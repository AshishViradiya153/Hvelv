"use client";

import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
} from "@/components/layouts";
import { TabPanel } from "@/features/documents/components/document-detail/components/TabPanel";
import { invalidateOrgContent } from "@/lib/query/invalidation";

import { DocumentDetailHeader } from "./DocumentDetailHeader";
import { useDocumentDetailPage } from "./useDocumentDetailPage";

// Only the active tab is rendered; keep the others out of first-load JS.
const AgreementAcceptanceTable = dynamic(
  () =>
    import("@/features/agreements").then((module) => ({
      default: module.AgreementAcceptanceTable,
    })),
  { ssr: false },
);
const DocumentAnalyticsPanel = dynamic(
  () =>
    import("@/features/analytics").then((module) => ({
      default: module.DocumentAnalyticsPanel,
    })),
  { ssr: false },
);
const DocumentVisitsTable = dynamic(
  () =>
    import("@/features/documents/components/manager/components/DocumentVisitsTable").then(
      (module) => ({ default: module.DocumentVisitsTable }),
    ),
  { ssr: false },
);
const VersionsList = dynamic(
  () =>
    import("@/features/documents/components/versions/components/VersionsList").then(
      (module) => ({
        default: module.VersionsList,
      }),
    ),
  { ssr: false },
);
const LinksTable = dynamic(
  () =>
    import("@/features/links").then((module) => ({
      default: module.LinksTable,
    })),
  { ssr: false },
);
const PermsTab = dynamic(
  () =>
    import("@/features/sharing").then((module) => ({
      default: module.PermsTab,
    })),
  { ssr: false },
);
const AssignTagsDialogHost = dynamic(
  () =>
    import("@/features/tags").then((module) => ({
      default: module.AssignTagsDialogHost,
    })),
  { ssr: false },
);

const ReplaceAgreementButton = dynamic(
  () =>
    import("@/features/agreements").then((module) => ({
      default: module.ReplaceAgreementButton,
    })),
  {
    ssr: false,
  },
);

interface DocumentDetailPageProps {
  organizationSlug: string;
  documentId: string;
  dataroomId?: string | undefined;
  dataroomScoped?: boolean | undefined;
}

function DocumentTitleSkeleton() {
  const { t } = useLingui();
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
        <Skeleton className="h-8 w-full max-w-64" />
        <div
          className="ml-auto flex shrink-0 items-center gap-2"
          aria-busy="true"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled
            text={t`Add Version`}
          />
          <Button type="button" size="sm" disabled text={t`Create link`} />
        </div>
      </div>
      <Skeleton className="h-4 w-40 max-w-full" />
    </div>
  );
}

export function DocumentDetailPage({
  organizationSlug,
  documentId,
  dataroomId,
  dataroomScoped,
}: DocumentDetailPageProps) {
  const { t } = useLingui();
  const page = useDocumentDetailPage({
    organizationSlug,
    documentId,
    dataroomId,
    dataroomScoped,
  });
  const isScopedRoomPage = page.isScopedRoomPage;

  const isReady = Boolean(page.document && page.organization);
  const loadError = page.docError ?? (page.organization ? null : page.orgError);
  const stillLoading =
    !isReady &&
    !loadError &&
    (page.docIsPending || page.docIsFetching || page.orgIsFetching);

  if (loadError) {
    const loadErrorStatus = (loadError as { status?: number | undefined })
      .status;
    if (loadErrorStatus === 404) {
      notFound();
    }
    return (
      <PageLayout
        title={t`Document`}
        size="full"
        scaffoldSectionClassName="h-full w-full pt-2 pb-0"
        navigationItems={page.navigationItems}
      >
        <ScaffoldContainer size="full">
          <ScaffoldSection isFullWidth>
            <div className="flex min-h-[40vh] items-center justify-center px-4">
              <div className="text-center">
                <span className="text-muted-foreground text-sm">
                  <Trans>
                    Could not load this document. Check your connection and try
                    again.
                  </Trans>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() =>
                    void (page.docError
                      ? page.refetchDocument()
                      : page.refetchOrganization())
                  }
                  text={<Trans>Retry</Trans>}
                />
              </div>
            </div>
          </ScaffoldSection>
        </ScaffoldContainer>
      </PageLayout>
    );
  }

  if (!stillLoading && !page.organization) {
    notFound();
  }

  if (!stillLoading && !page.document) {
    notFound();
  }

  const linksLoading =
    stillLoading ||
    (page.showsLinksTable && page.linksIsPending && page.links.length === 0);

  const linksTable = page.showsLinksTable ? (
    <LinksTable
      links={page.links}
      total={page.linksTotal}
      pageCount={page.linksPageCount}
      perPage={page.linksPerPage}
      documentId={documentId}
      organizationSlug={organizationSlug}
      organizationId={page.organizationId ?? ""}
      linkPresets={page.linkPresets}
      agreements={page.agreements}
      tags={page.tags}
      documentDownloadOnly={page.document?.downloadOnly ?? false}
      documentType={page.document?.type ?? null}
      resourceName={page.document?.name ?? ""}
      linkTableFilters={page.linkTableFilters}
      advGate={page.advGate}
      isLoading={linksLoading}
      isFetching={page.linksIsFetching}
      error={page.linksError}
      onRetry={() => void page.refetchLinks()}
    />
  ) : null;

  const visitsTable = (
    <DocumentVisitsTable
      organizationSlug={organizationSlug}
      documentId={documentId}
      documentType={page.document?.type ?? null}
      dataroomId={isScopedRoomPage ? page.dataroomScopeId : undefined}
      enabled={page.isOverviewTab}
      refreshInterval={page.isOverviewTab ? 10000 : undefined}
      isLoading={stillLoading}
    />
  );

  const analyticsPanel = (
    <DocumentAnalyticsPanel
      organizationSlug={organizationSlug}
      organizationId={page.organizationId ?? ""}
      documentId={documentId}
      documentType={page.document?.type ?? null}
      documentContentType={page.document?.contentType ?? null}
      documentPageCount={page.document?.pageCount ?? null}
      dataroomId={isScopedRoomPage ? page.dataroomScopeId : undefined}
      versions={page.versions}
    />
  );

  const overviewPanel = (
    <div className="space-y-6">
      {visitsTable}
      {isScopedRoomPage ? null : linksTable}
    </div>
  );

  return (
    <>
      <PageLayout
        title={
          isReady && page.document && page.organization ? (
            <DocumentDetailHeader
              page={page}
              document={page.document}
              organizationSlug={organizationSlug}
              organizationId={page.organization.id}
              roomScopeId={isScopedRoomPage ? page.dataroomScopeId : undefined}
            />
          ) : (
            <DocumentTitleSkeleton />
          )
        }
        size="full"
        scaffoldSectionClassName="h-full w-full pt-2 pb-0"
        navigationItems={page.navigationItems}
      >
        <ScaffoldContainer size="full">
          <ScaffoldSection isFullWidth>
            <TabPanel
              activeTab={page.activeTab}
              overview={overviewPanel}
              analytics={analyticsPanel}
              versions={
                <VersionsList
                  documentId={documentId}
                  organizationSlug={organizationSlug}
                  organizationId={page.organizationId ?? ""}
                />
              }
              permissions={
                <PermsTab
                  organizationSlug={organizationSlug}
                  organizationId={page.organizationId ?? ""}
                  documentId={documentId}
                  documentName={page.document?.name ?? ""}
                  downloadOnly={page.document?.downloadOnly ?? false}
                  roomScopeId={
                    isScopedRoomPage ? page.dataroomScopeId : undefined
                  }
                />
              }
              activity={
                page.canCollectAcceptances ? (
                  <AgreementAcceptanceTable
                    organizationSlug={organizationSlug}
                    organizationId={page.organizationId ?? ""}
                    documentId={documentId}
                  />
                ) : null
              }
              fallback={linksTable}
            />
          </ScaffoldSection>
        </ScaffoldContainer>
      </PageLayout>
      {isReady && page.document ? (
        <>
          <AssignTagsDialogHost
            session={page.assignTagsFlow.session}
            tagOptions={page.assignTagsFlow.tagOptions}
            handleCreateTag={page.assignTagsFlow.handleCreateTag}
            isAssignTagsPending={page.assignTagsFlow.isAssignTagsPending}
            onClose={page.assignTagsFlow.close}
            saveTagIdsMany={page.assignTagsFlow.saveTagIdsMany}
            onAfterSave={async () => {
              await page.refetchDocument();
              await invalidateOrgContent(organizationSlug);
            }}
            LimitDialog={page.assignTagsFlow.LimitDialog}
          />
          {page.isReplaceAgreementOpen && page.isAgreement && (
            <ReplaceAgreementButton
              key={page.document.id}
              documentId={page.document.id}
              organizationSlug={organizationSlug}
              documentContentType={page.document.contentType}
              documentType={page.document.type}
              onSuccess={page.handleReplaceSuccess}
            />
          )}
          {page.advGate.LimitDialog}
        </>
      ) : null}
    </>
  );
}
