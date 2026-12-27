"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { MoveDragMonitor } from "@hvelv/ui/components/dataTable/moveDragMonitor";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { File } from "@hvelv/ui/components/icons";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { useContentNodes } from "@/features/content/hooks/useContentNodes";
import { useListParams } from "@/features/content/hooks/useListParams";
import { hasContentFilters } from "@/features/content/shared/tables/params/tableParams.ts";
import { useOptionalRoomReadOnly } from "@/features/datarooms";
import {
  EmptyTrashState,
  EmptyWithDropTarget,
  useMoveEnabled,
} from "@/features/folders";
import { useOrg } from "@/features/organization";
import { useTagFilterNavigation } from "@/features/tags";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";
import { isFirstPageLoading } from "@/lib/query/options";

import { ContentActions } from "./ContentActions";
import { ContentCard } from "./ContentCard";
import { useSetContentEmpty } from "./ContentEmptyProvider";
import { ContentTable } from "./ContentTable";
import { TreeBtn, TreeSheet } from "./TreeSheet";

interface SectionProps {
  organizationSlug: string;
  activeFilter?: ContentFilter | undefined;
  space?: "library" | "personal" | undefined;
  context?: ContentCtx | undefined;
  mobileTree?: ReactNode | undefined;
}

export default function Section({
  organizationSlug,
  activeFilter = "organization",
  space = "library",
  context,
  mobileTree,
}: SectionProps) {
  const { t } = useLingui();
  const isMobile = useIsMobile();
  const canContentMove = useMoveEnabled();
  const readOnly = useOptionalRoomReadOnly();
  const isDataroom = context?.type === "dataroom";
  const showMobileTree = Boolean(mobileTree) && isMobile;
  const [treeOpen, setTreeOpen] = useState(false);

  const listParams = useListParams({
    listScope: isDataroom
      ? "dataroom"
      : space === "personal"
        ? "personal"
        : "library",
  });
  const { selectedTagIds } = useTagFilterNavigation();
  const folderId = useOpenFolderId() ?? undefined;

  const {
    organizationId,
    isPending: orgIsPending,
    error: orgError,
    refetch: refetchOrg,
  } = useOrg();

  const resolvedOrganizationId =
    (isDataroom ? context.organizationId || organizationId : organizationId) ??
    "";

  const dataroomId = context?.type === "dataroom" ? context.dataroomId : "";

  const identityReady = Boolean(resolvedOrganizationId);
  const {
    items,
    scopeKey,
    total,
    pageCount,
    isPending: contentIsPending,
    isFetching: contentIsFetching,
    error: contentError,
    refetch: refetchContent,
  } = useContentNodes({
    organizationSlug,
    organizationId: resolvedOrganizationId || undefined,
    dataroomId: isDataroom ? dataroomId : null,
    activeFilter,
    space,
    folderId,
    tagIds: selectedTagIds,
    contentPage: listParams.contentPage,
    contentPerPage: listParams.contentPerPage,
    contentSort: listParams.contentSort,
    contentName: listParams.contentName,
    cCf: listParams.cCf,
    cCt: listParams.cCt,
    documentsUser: listParams.documentsUser,
    documentsDataRoom: listParams.documentsDataRoom,
    documentsUploadedBy: listParams.documentsUploadedBy,
    documentsTypes: listParams.documentsTypes,
    documentsViewStatus: listParams.documentsViewStatus,
    documentsLinkStatus: listParams.documentsLinkStatus,
    documentsAgreement: listParams.documentsAgreement,
    documentsLibrary: listParams.documentsLibrary,
    enabled: identityReady && (!isDataroom || Boolean(dataroomId)),
  });

  const loading = isFirstPageLoading(contentIsPending, items, !orgIsPending);
  const hasContent = items.length > 0;
  const hasActiveFilters = hasContentFilters(listParams, {
    tagIds: selectedTagIds,
  });

  const setContentEmpty = useSetContentEmpty();
  // A failed read is not an empty library: the empty state would invite
  // the user to upload duplicates.
  const isEmptyResult =
    !loading &&
    !contentError &&
    !orgError &&
    !hasContent &&
    !hasActiveFilters &&
    total === 0;
  const reportEmpty = isEmptyResult && activeFilter !== "deleted";
  useEffect(() => {
    setContentEmpty?.(reportEmpty);
    return () => {
      setContentEmpty?.(false);
    };
  }, [reportEmpty, setContentEmpty]);

  const filteredEmptyState =
    !loading &&
    !contentError &&
    !orgError &&
    total === 0 &&
    hasActiveFilters ? (
      <p className="text-muted-foreground w-full py-10 text-center text-sm">
        {t`No content matches these filters.`}
      </p>
    ) : undefined;

  if (isEmptyResult) {
    if (activeFilter === "deleted") {
      return (
        <EmptyTrashState organizationSlug={organizationSlug} space={space} />
      );
    }
    return (
      <EmptyWithDropTarget
        folderId={folderId}
        organizationSlug={organizationSlug}
        context={context}
        activeFilter={activeFilter}
        space={space}
        readOnly={readOnly}
      />
    );
  }

  return (
    <ContentCard
      className="flex-1"
      before={canContentMove ? <MoveDragMonitor /> : null}
    >
      {showMobileTree ? (
        <TreeSheet
          open={treeOpen}
          onOpenChange={setTreeOpen}
          tree={mobileTree}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {showMobileTree ? (
              <TreeBtn onClick={() => setTreeOpen(true)} />
            ) : null}
            <TableSectionHeader
              icon={File}
              title={<Trans>Content</Trans>}
              count={!loading && total > 0 ? total : undefined}
              countSkeleton={loading && total === 0}
              aria-busy={loading}
              className="mb-0"
            />
          </div>
          {context?.type === "dataroom" ? (
            <ContentActions
              context={context}
              activeFilter={activeFilter}
              enabled={!loading}
            />
          ) : null}
        </div>
        {contentError ? (
          <DataTableErrorBanner
            error={contentError}
            hasRows={hasContent}
            fallback={t`Content could not be loaded.`}
            onRetry={() => void refetchContent()}
          />
        ) : null}
        {orgError ? (
          <DataTableErrorBanner
            error={orgError}
            hasRows={hasContent}
            fallback={t`Content could not be loaded.`}
            onRetry={() => void refetchOrg()}
          />
        ) : null}
        {total > 0 || hasActiveFilters || loading || Boolean(contentError) ? (
          <ContentTable
            items={items}
            total={total}
            pageCount={pageCount}
            perPage={listParams.contentPerPage}
            organizationSlug={organizationSlug}
            organizationId={resolvedOrganizationId}
            activeFilter={activeFilter}
            space={space}
            context={context}
            selectionScopeKey={scopeKey}
            isLoading={loading}
            isFetching={contentIsFetching}
            skeletonRowCount={listParams.contentPerPage}
            emptyState={contentError ? null : filteredEmptyState}
          />
        ) : null}
      </div>
    </ContentCard>
  );
}
