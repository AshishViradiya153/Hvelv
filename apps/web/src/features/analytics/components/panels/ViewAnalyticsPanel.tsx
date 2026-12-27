"use client";

import { memo } from "react";

import { VideoAudioViewChart } from "@/features/analytics/components/VideoAudioViewChart";
import { ViewAnalytics } from "@/features/analytics/components/ViewAnalytics";
import useViewUserAgent from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import usePageDuration from "@/features/analytics/hooks/query/visits/usePageDuration";
import usePlaybackSegments from "@/features/analytics/hooks/query/visits/usePlaybackSegments";
import useViewLinkClicks from "@/features/analytics/hooks/query/visits/useViewLinkClicks";
import { getDocumentTypeFlags } from "@/features/analytics/shared/utils/analytics.ts";
import type { OrgScope } from "@/lib/query/orgScope";

export type ViewAnalyticsPanelProps = OrgScope & {
  linkId?: string | null | undefined;
  viewId: string;
  documentId?: string | null | undefined;
  documentPageCount: number | null;
  versionNumber: number | null | undefined;
  versionPageCount: number | null | undefined;
  documentType?: string | null | undefined;
  documentContentType?: string | null | undefined;
  documentLength?: number | null | undefined; // Video/audio length in seconds
  sheetNames?: string[] | null | undefined;
  isDownloadOnly?: boolean | undefined;
  viewedAt?: Date | string | null | undefined;
};

function ViewAnalyticsPanelInner({
  organizationSlug,
  organizationId,
  linkId,
  viewId,
  documentId,
  documentPageCount,
  versionNumber: propVersionNumber,
  versionPageCount: propVersionPageCount,
  documentType,
  documentContentType,
  documentLength,
  sheetNames,
  isDownloadOnly = false,
  viewedAt,
}: ViewAnalyticsPanelProps) {
  const documentTypeFlags = getDocumentTypeFlags(
    documentType,
    documentContentType,
  );
  const { isAudioOrVideo, isLink } = documentTypeFlags;

  const {
    userAgent,
    isPending: userAgentIsPending,
    error: userAgentError,
  } = useViewUserAgent({
    organizationSlug,
    organizationId,
    linkId: linkId ?? undefined,
    documentId: documentId ?? undefined,
    viewId,
    viewedAt,
  });

  const {
    pageDuration,
    isPending: pageDurationIsPending,
    error: pageDurationError,
  } = usePageDuration({
    organizationSlug,
    organizationId,
    linkId: linkId ?? undefined,
    documentId: documentId ?? undefined,
    viewId,
    enabled: !isDownloadOnly && !!documentId && !isAudioOrVideo && !isLink,
    viewedAt,
  });

  const {
    playbackSegments,
    isPending: playbackSegmentsIsPending,
    error: playbackSegmentsError,
  } = usePlaybackSegments({
    organizationSlug,
    organizationId,
    documentId: documentId || "",
    viewId,
    viewedAt,
    enabled: !isDownloadOnly && !!documentId && isAudioOrVideo,
  });

  const {
    linkClicks,
    isPending: linkClicksIsPending,
    error: linkClicksError,
  } = useViewLinkClicks({
    organizationSlug,
    organizationId,
    linkId: linkId ?? undefined,
    documentId: documentId ?? undefined,
    viewId,
    versionNumber: propVersionNumber,
    viewedAt,
    enabled: !isAudioOrVideo,
  });

  if (isDownloadOnly) {
    return (
      <ViewAnalytics
        pageDuration={null}
        pageDurationLoading={false}
        pageDurationError={null}
        userAgent={userAgent}
        userAgentLoading={userAgentIsPending}
        userAgentError={userAgentError}
        linkClicks={null}
        linkClicksLoading={false}
        linkClicksError={null}
        documentPageCount={documentPageCount}
        versionNumber={propVersionNumber ?? null}
        versionPageCount={propVersionPageCount ?? null}
        documentContentType={documentContentType}
        documentType={documentType}
        sheetNames={sheetNames}
        isDownloadOnly={true}
        organizationSlug={organizationSlug}
        documentId={documentId}
      />
    );
  }

  if (isAudioOrVideo) {
    return (
      <VideoAudioViewChart
        playbackSegments={playbackSegments}
        loading={playbackSegmentsIsPending}
        error={playbackSegmentsError}
        documentLength={documentLength ?? null}
        versionNumber={propVersionNumber ?? null}
        userAgent={userAgent}
        userAgentLoading={userAgentIsPending}
        userAgentError={userAgentError}
        organizationSlug={organizationSlug}
      />
    );
  }

  return (
    <ViewAnalytics
      pageDuration={pageDuration}
      pageDurationLoading={pageDurationIsPending}
      pageDurationError={pageDurationError}
      userAgent={userAgent}
      userAgentLoading={userAgentIsPending}
      userAgentError={userAgentError}
      linkClicks={linkClicks}
      linkClicksLoading={linkClicksIsPending}
      linkClicksError={linkClicksError}
      documentPageCount={documentPageCount}
      versionNumber={propVersionNumber ?? null}
      versionPageCount={propVersionPageCount ?? null}
      documentContentType={documentContentType}
      documentType={documentType}
      sheetNames={sheetNames}
      organizationSlug={organizationSlug}
      documentId={documentId}
    />
  );
}

function viewAnalyticsPanelAreEqual(
  prev: ViewAnalyticsPanelProps,
  next: ViewAnalyticsPanelProps,
): boolean {
  const viewedAtEqual =
    prev.viewedAt === next.viewedAt ||
    (prev.viewedAt != null &&
      next.viewedAt != null &&
      new Date(prev.viewedAt).getTime() === new Date(next.viewedAt).getTime());
  return (
    viewedAtEqual &&
    prev.organizationSlug === next.organizationSlug &&
    prev.organizationId === next.organizationId &&
    prev.linkId === next.linkId &&
    prev.viewId === next.viewId &&
    prev.documentId === next.documentId &&
    prev.documentPageCount === next.documentPageCount &&
    prev.versionNumber === next.versionNumber &&
    prev.versionPageCount === next.versionPageCount &&
    prev.documentType === next.documentType &&
    prev.documentContentType === next.documentContentType &&
    prev.documentLength === next.documentLength &&
    prev.isDownloadOnly === next.isDownloadOnly &&
    (prev.sheetNames === next.sheetNames ||
      (Array.isArray(prev.sheetNames) &&
        Array.isArray(next.sheetNames) &&
        prev.sheetNames.length === next.sheetNames.length &&
        prev.sheetNames.every((s, i) => s === next.sheetNames?.[i])))
  );
}

export const ViewAnalyticsPanel = memo(
  ViewAnalyticsPanelInner,
  viewAnalyticsPanelAreEqual,
);
