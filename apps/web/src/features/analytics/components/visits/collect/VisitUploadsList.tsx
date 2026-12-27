"use client";

import { useLingui } from "@lingui/react/macro";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import type { VisitUpload } from "@/features/analytics/server/queries/visits/visitors/visitUploads";
import { DocumentTypeIcon } from "@/features/documents";
import { documentTypeLabel } from "@/lib/constants/fileTypes";
import {
  getDataroomDocDetailUrl,
  roomFolderUrl,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrganizationFolderUrl,
  getOrgDocDetailUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";

import { ViewerCell } from "../ViewerCell";

type Props = {
  organizationSlug: string;
  uploads: VisitUpload[];
};

const crumbLinkClass =
  "text-muted-foreground hover:text-foreground underline-offset-2 hover:underline hover:decoration-dotted";

function folderHref(
  organizationSlug: string,
  dataRoomId: string | null,
  folderId: string | null,
): string {
  if (dataRoomId) {
    return roomFolderUrl(organizationSlug, dataRoomId, folderId);
  }
  return getOrganizationFolderUrl(organizationSlug, "organization", folderId);
}

function FolderPathLinks({
  organizationSlug,
  row,
  rootLabel,
}: {
  organizationSlug: string;
  row: VisitUpload;
  rootLabel: string;
}) {
  const crumbs = row.folderCrumbs;
  if (crumbs.length === 0) {
    return (
      <Link
        href={folderHref(organizationSlug, row.dataRoomId, null)}
        className={`${crumbLinkClass} block truncate text-xs`}
      >
        {rootLabel}
      </Link>
    );
  }

  return (
    <nav
      aria-label={crumbs.map((crumb) => crumb.name).join(" / ")}
      className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs"
    >
      {crumbs.map((crumb, index) => (
        <span
          key={crumb.id}
          className="inline-flex min-w-0 items-center gap-x-1"
        >
          {index > 0 ? (
            <span className="text-muted-foreground" aria-hidden>
              /
            </span>
          ) : null}
          <Link
            href={folderHref(organizationSlug, row.dataRoomId, crumb.id)}
            className={crumbLinkClass}
          >
            {crumb.name}
          </Link>
        </span>
      ))}
    </nav>
  );
}

function VisitUploadRow({
  organizationSlug,
  row,
  rootLabel,
}: {
  organizationSlug: string;
  row: VisitUpload;
  rootLabel: string;
}) {
  return (
    <tr>
      <td className="px-1 py-1.5">
        <div
          role="presentation"
          className="flex min-w-0 items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <DocumentTypeIcon
            value={row.contentType ?? row.type}
            className="h-4 w-4 shrink-0"
          />
          <div className="min-w-0">
            <Link
              href={
                row.dataRoomId
                  ? getDataroomDocDetailUrl(
                      organizationSlug,
                      row.dataRoomId,
                      row.documentId,
                    )
                  : getOrgDocDetailUrl(organizationSlug, row.documentId)
              }
              className="text-foreground block truncate underline-offset-3 hover:underline hover:decoration-dotted"
            >
              {row.name}
            </Link>
            <FolderPathLinks
              organizationSlug={organizationSlug}
              row={row}
              rootLabel={rootLabel}
            />
          </div>
        </div>
      </td>
      <td className="text-muted-foreground px-1 py-1.5 whitespace-nowrap">
        {documentTypeLabel(row.type, row.contentType)}
      </td>
      <td className="px-1 py-1.5">
        <ViewerCell
          viewerEmail={row.uploadedByEmail}
          actorType="VIEWER"
          align="left"
        />
      </td>
      <td className="text-muted-foreground px-1 py-1.5 whitespace-nowrap">
        <FormattedDateTime date={row.uploadedAt} />
      </td>
    </tr>
  );
}

export function VisitUploadsList({ organizationSlug, uploads }: Props) {
  const { t } = useLingui();

  if (uploads.length === 0) return null;

  const rootLabel = t`Root`;

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-muted-foreground text-left text-xs font-medium">
          <th className="px-1 pb-2">{t`Name`}</th>
          <th className="px-1 pb-2">{t`Type`}</th>
          <th className="px-1 pb-2">{t`Added By`}</th>
          <th className="px-1 pb-2">{t`Uploaded`}</th>
        </tr>
      </thead>
      <tbody>
        {uploads.map((row) => (
          <VisitUploadRow
            key={row.documentId}
            organizationSlug={organizationSlug}
            row={row}
            rootLabel={rootLabel}
          />
        ))}
      </tbody>
    </table>
  );
}
