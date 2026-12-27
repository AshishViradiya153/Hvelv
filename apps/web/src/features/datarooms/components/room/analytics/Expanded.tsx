"use client";

import { memo, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  AvgPageDurationChart,
  getDocumentTypeFlags,
  LinkClickAnalyticsPanel,
  PlaybackDropoffChart,
  useExpandedAnalytics,
  useVersionSelection,
  type DocumentAnalyticsTrackInput,
} from "@/features/analytics";
import { useDocumentVersions } from "@/features/documents";
import { useOrg } from "@/features/organization";

interface ExpandedProps {
  organizationSlug: string;
  documentId: string;
  documentType: string | null;
  documentContentType: string | null;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  track?: DocumentAnalyticsTrackInput | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}

export const Expanded = memo(function Expanded({
  organizationSlug,
  documentId,
  documentType,
  documentContentType,
  dataroomId,
  groupId,
  track,
  startDate,
  endDate,
}: ExpandedProps) {
  const { t } = useLingui();
  const { organizationId } = useOrg();

  const documentTypeFlags = useMemo(
    () => getDocumentTypeFlags(documentType, documentContentType),
    [documentType, documentContentType],
  );
  const { isAudioOrVideo, isLink } = documentTypeFlags;

  const { versions, isPending: versionsIsPending } = useDocumentVersions({
    organizationSlug,
    organizationId,
    documentId,
    enabled: !isLink,
  });

  const primaryVersion = useMemo(() => {
    if (versions.length === 0) return null;
    return versions.find((version) => version.isPrimary) ?? versions[0] ?? null;
  }, [versions]);
  const versionSelection = useVersionSelection(versions);

  const since = useMemo(
    () => (startDate ? Math.floor(startDate.getTime() / 1000) : undefined),
    [startDate],
  );
  const until = useMemo(
    () => (endDate ? Math.floor(endDate.getTime() / 1000) : undefined),
    [endDate],
  );

  const useCache =
    !isAudioOrVideo &&
    !isLink &&
    !!track &&
    primaryVersion !== null &&
    startDate !== undefined &&
    endDate !== undefined;

  const cached = useExpandedAnalytics({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber: primaryVersion?.versionNumber ?? 0,
    since,
    until,
    dataroomId,
    groupId,
    enabled: useCache,
  });

  if (isLink) {
    return (
      <div className="space-y-6">
        <LinkClickAnalyticsPanel
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          dataroomId={dataroomId}
          groupId={groupId}
          since={since}
          until={until}
        />
      </div>
    );
  }

  if (!versionsIsPending && (!primaryVersion || versions.length === 0)) {
    return (
      <div className="text-muted-foreground p-4 text-center text-sm">
        {t`No document versions available`}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isAudioOrVideo ? (
        <PlaybackDropoffChart
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          versions={versionsIsPending ? [] : versions}
          documentLength={primaryVersion?.length ?? null}
          since={since}
          until={until}
          dataroomId={dataroomId}
          groupId={groupId}
          versionSelection={versionSelection}
        />
      ) : (
        <AvgPageDurationChart
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          versions={versionsIsPending ? [] : versions}
          documentPageCount={primaryVersion?.pageCount ?? 0}
          documentContentType={documentContentType}
          documentType={documentType}
          since={since}
          until={until}
          dataroomId={dataroomId}
          groupId={groupId}
          cachedCoreMetrics={useCache ? cached.coreMetrics : undefined}
          cachedPageDuration={useCache ? cached.pageDuration : undefined}
          cachedLoading={useCache ? cached.isPending : undefined}
          cachedError={useCache ? cached.error : undefined}
          versionSelection={versionSelection}
        />
      )}
    </div>
  );
});
