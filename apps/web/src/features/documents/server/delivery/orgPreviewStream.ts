import type { MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest } from "next/server";

import type { OrganizationId, UserId } from "@hvelv/shared/lib/ids";

import { contentScopeForRole } from "@/features/auth";
import { resolvePreviewStream } from "@/features/documents/server/delivery/previewStreamConfig";
import { streamVersionInline } from "@/features/documents/server/delivery/streamVersionInline";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import {
  getOrgDocVersion,
  requireDocId,
} from "@/features/documents/server/versions/orgDocVersion";
import type { DocumentAccessRecord, Organization } from "@/lib/api/context";
import { filterVisibleRooms } from "@/lib/api/roomExclusion";
import { auditDoc, shouldAuditView } from "@/lib/audit/dataroomDocAudit";
import { orgS3Options } from "@/lib/storage/s3Client";

/** Structural preview context (session or API-key actor). */
export interface OrgPreviewContext {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  role: MemberRole;
  organization: Organization;
  document: DocumentAccessRecord;
}

export async function streamOrgPreview(
  request: NextRequest,
  context: OrgPreviewContext,
  documentIdParam: string,
) {
  const documentId = requireDocId(documentIdParam);
  const requestedDataroomId =
    request.nextUrl.searchParams.get("dataroomId")?.trim() || undefined;
  const allowTrashed = request.nextUrl.searchParams.get("trashed") === "1";

  const { document, version } = await getOrgDocVersion({
    documentId,
    organizationId: context.organizationId,
    document: context.document,
    allowTrashed,
  });
  const trashedPreview =
    document.status !== "active" || document.deletedAt != null;

  // Converted docs/slides preview as their stored PDF: same bytes the viewer searches, through the
  // existing PDF preview. Downloads keep serving the original via versionS3Key, which is untouched.
  const previewVersion =
    (version.type === "docs" || version.type === "slides") &&
    version.convertedPdfPath
      ? {
          ...version,
          originalFilePath: version.convertedPdfPath,
          contentType: "application/pdf",
        }
      : version;
  const { meta } = resolvePreviewStream(previewVersion);

  if (shouldAuditView(request.headers.get("range"))) {
    // The room is derived from the document, never taken from the query
    // param: that hint can be stale, absent, or point at another room.
    // Trash inspection previews a document whose placements are trashed.
    const placementRoomIds = await dataroomIdsForDocument(
      documentId,
      context.organizationId,
      { status: trashedPreview ? "any" : "active" },
    );
    const visibleRoomIds = await filterVisibleRooms(
      {
        userId: context.userId,
        scope: contentScopeForRole(context.role),
      },
      placementRoomIds,
    );
    const dataroomId =
      requestedDataroomId && visibleRoomIds.includes(requestedDataroomId)
        ? requestedDataroomId
        : visibleRoomIds[0];
    auditDoc({
      dataroomId,
      organizationId: context.organizationId,
      user: {
        id: context.userId,
        name: "",
        email: context.userEmail,
      },
      action: "DATAROOM_DOCUMENT_VIEWED",
      document,
      version,
      req: request,
      allowTrashedPlacement: trashedPreview,
    });
  }

  return streamVersionInline({
    request,
    organizationId: document.organizationId,
    version: previewVersion,
    docName: document.name,
    fallbackMime: meta.fallbackMime,
    fallbackName: meta.fallbackName,
    s3Options: orgS3Options(context, document.organizationId),
  });
}
