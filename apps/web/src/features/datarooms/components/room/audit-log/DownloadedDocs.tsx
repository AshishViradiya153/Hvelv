"use client";

import { useLingui } from "@lingui/react/macro";

import { ArrowUpRight } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { DocumentTypeIcon, useDocsByIds } from "@/features/documents";
import { useOrg } from "@/features/organization";
import { getDocumentTypeFromFilename } from "@/lib/utils/file/fileHelpers";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";

interface DownloadedDocsProps {
  documentIds: string[];
  organizationSlug: string;
  dataroomId: string;
  downloadedAt: string;
}

export function DownloadedDocs({
  documentIds,
  organizationSlug,
  dataroomId,
  downloadedAt,
}: DownloadedDocsProps) {
  const { t } = useLingui();
  const { organizationId } = useOrg();
  const documentCount = documentIds.length;
  const downloadedDocumentsTitle = t`Downloaded Documents (${documentCount})`;
  const { documents, isPending, error } = useDocsByIds({
    organizationSlug,
    organizationId,
    documentIds,
    enabled: documentIds.length > 0,
  });

  if (isPending) {
    return (
      <div className="px-4 py-3">
        <div className="text-muted-foreground mb-2 text-sm font-medium">
          {downloadedDocumentsTitle}
        </div>
        <div className="text-muted-foreground text-sm">{t`Loading...`}</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-4 py-3">
        <div className="text-muted-foreground mb-2 text-sm font-medium">
          {downloadedDocumentsTitle}
        </div>
        <div className="text-muted-foreground text-sm">
          {t`Failed to load documents`}
        </div>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="px-4 py-3">
        <div className="text-muted-foreground mb-2 text-sm font-medium">
          {downloadedDocumentsTitle}
        </div>
        <div className="text-muted-foreground text-sm">
          {t`No document information available`}
        </div>
      </div>
    );
  }

  const getDocumentUrl = (documentId: string) =>
    getDataroomDocDetailUrl(organizationSlug, dataroomId, documentId);

  return (
    <div className="px-4 py-3">
      <div className="text-muted-foreground mb-3 text-sm font-medium">
        {downloadedDocumentsTitle}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 min-[640px]:grid-cols-4">
        {documents.map((doc, index) => {
          const documentType = getDocumentTypeFromFilename(doc.name);
          const documentUrl = getDocumentUrl(doc.id);

          return (
            <Link
              key={doc.id}
              href={documentUrl}
              className="group hover:bg-muted flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-muted-foreground flex h-5 w-5 shrink-0 items-center justify-center text-xs font-medium">
                {index + 1}
              </span>
              <DocumentTypeIcon
                value={doc.contentType || documentType}
                className="text-muted-foreground h-4 w-4 shrink-0"
                size={16}
              />
              <span className="text-muted-foreground group-hover:text-foreground min-w-0 flex-1 text-sm underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                <ScrollText>{doc.name}</ScrollText>
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <FormattedDateTime
                  date={downloadedAt}
                  relative={false}
                  formatOptions={{
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  }}
                  className="text-muted-foreground text-xs"
                />
                <ArrowUpRight className="text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
