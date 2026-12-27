"use client";

import {
  useViewerFilter,
  type ViewerFilter,
} from "@/features/analytics/hooks/useViewerFilter";
import { useVerifiedFilter, type VerifiedFilter } from "@/features/content";
import type { OrgScope } from "@/lib/query/orgScope";

type ChartViewerFilterOptions = OrgScope & {
  documentId: string;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  verified?: VerifiedFilter | undefined;
  viewer?: ViewerFilter | undefined;
};

export function useChartFilter({
  organizationSlug: _organizationSlug,
  organizationId: _organizationId,
  documentId: _documentId,
  since: _since,
  until: _until,
  excludeInternal: _excludeInternal = false,
  dataroomId: _dataroomId,
  groupId: _groupId,
  verified: verifiedProp,
  viewer: viewerProp,
}: ChartViewerFilterOptions) {
  const defaultVerified = useVerifiedFilter("documentAnalytics");
  const defaultViewer = useViewerFilter();
  const verified = verifiedProp ?? defaultVerified;
  const { selectedEmails, isActive: isViewerFilterActive } =
    viewerProp ?? defaultViewer;

  const isFilterActive = isViewerFilterActive || verified.isActive;

  // Filter params travel to the handlers, which resolve view scope
  // server-side — no client-side view-id round trip (URL size).
  return {
    isFilterActive,
    isViewerFilterActive,
    isVerifiedFilterActive: verified.isActive,
    viewerEmails: selectedEmails,
    verifiedOnly: verified.isActive,
  };
}
