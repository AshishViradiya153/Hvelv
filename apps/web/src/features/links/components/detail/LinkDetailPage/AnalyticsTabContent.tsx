"use client";

import {
  DocumentAnalyticsPanel,
  isLinkDocumentType,
} from "@/features/analytics";
import type { LinkPage } from "@/features/content/server";
import { useDocumentVersions } from "@/features/documents";
import { ExpandedLinkVisits } from "@/features/links/components/table/LinksTable.cells";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import type { OrgScope } from "@/lib/query/orgScope";

type AnalyticsTabContentProps = OrgScope & {
  link: LinkPage;
};

export function AnalyticsTabContent({
  organizationSlug,
  organizationId,
  link,
}: AnalyticsTabContentProps) {
  const documentId = link.document?.id;

  return (
    <div className="space-y-6">
      {documentId ? (
        <LinkDocumentAnalytics
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          linkId={link.id}
          documentId={documentId}
          documentType={link.document?.type ?? null}
          documentContentType={link.document?.contentType ?? null}
        />
      ) : null}
      <ExpandedLinkVisits
        linkId={link.id}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        dataRoomId={
          link.linkType === LINK_TYPE.DATAROOM_LINK
            ? (link.dataRoomId ?? undefined)
            : undefined
        }
        groupId={link.groupId ?? undefined}
        fileRequestMode={link.linkType === LINK_TYPE.FILE_REQUEST_LINK}
        documentType={link.document?.type ?? null}
      />
    </div>
  );
}

function LinkDocumentAnalytics({
  organizationSlug,
  organizationId,
  linkId,
  documentId,
  documentType,
  documentContentType,
}: {
  organizationSlug: string;
  organizationId?: string | undefined;
  linkId?: string | undefined;
  documentId: string;
  documentType: string | null;
  documentContentType: string | null;
}) {
  // Link documents are click-only; their panel needs no version list.
  const isLinkDocument = isLinkDocumentType(documentType);
  const { versions, isPending: versionsIsPending } = useDocumentVersions({
    organizationSlug,
    organizationId,
    documentId,
    enabled: !isLinkDocument,
  });

  return (
    <DocumentAnalyticsPanel
      organizationSlug={organizationSlug}
      organizationId={organizationId}
      documentId={documentId}
      documentType={documentType}
      documentContentType={documentContentType}
      linkId={linkId}
      versions={isLinkDocument || versionsIsPending ? [] : versions}
    />
  );
}
