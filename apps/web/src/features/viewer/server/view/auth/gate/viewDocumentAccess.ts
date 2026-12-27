import "server-only";

import { db } from "@hvelv/db";

import { loadDocEnforcementFlags } from "@/features/sharing/server";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { ApiError } from "@/lib/api/errors";

export type LinkForAsset = {
  id: string;
  organizationId: string;
  linkType: string;
  documentId: string | null;
  dataRoomId: string | null;
  groupId: string | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  allowDownload: boolean | null;
};
export const linkAssetSelect = {
  id: true,
  linkType: true,
  organizationId: true,
  documentId: true,
  dataRoomId: true,
  groupId: true,
  audienceType: true,
  allowDownload: true,
  isArchived: true,
  expiresAt: true,
  domainId: true,
  password: true,
  emailProtected: true,
  emailAuthenticated: true,
  enableAllowList: true,
  enableDenyList: true,
  allowList: true,
  denyList: true,
} as const;
export type ViewSession = {
  documentId: string | null;
  dataRoomId: string | null;
  viewType: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  verified?: boolean | undefined;
};
export function resolveViewDocId(params: {
  link: Pick<LinkForAsset, "linkType" | "documentId">;
  queryDocId: string | null | undefined;
  view: ViewSession | null;
}): string {
  const { link, view } = params;
  const queryDocId = params.queryDocId?.trim() || null;
  if (link.linkType === "DATAROOM_LINK") {
    if (view?.viewType === "DOCUMENT_VIEW" && view.documentId) {
      if (queryDocId && queryDocId !== view.documentId) {
        throw new ApiError({
          code: "forbidden",
          message: "Document does not match this view session",
        });
      }
      return view.documentId;
    }
    const docId = queryDocId ?? view?.documentId ?? link.documentId ?? "";
    if (!docId) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }
    return docId;
  }
  if (link.linkType === "FILE_REQUEST_LINK") {
    const docId = queryDocId ?? view?.documentId ?? link.documentId ?? "";
    if (!docId) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }
    return docId;
  }
  const docId = link.documentId ?? view?.documentId;
  if (!docId) {
    throw new ApiError({
      code: "not_found",
      message: "Document not found",
    });
  }
  if (queryDocId && queryDocId !== docId) {
    throw new ApiError({
      code: "forbidden",
      message: "Document does not match this link",
    });
  }
  return docId;
}
export type ViewDocAccess = {
  canView: boolean;
  canDownload: boolean;
};
/** A link that grants a document outright: view it, download if the link allows. */
function linkLevelAccess(
  link: Pick<LinkForAsset, "allowDownload">,
  isPreview: boolean,
): ViewDocAccess {
  return {
    canView: true,
    canDownload: isPreview ? false : Boolean(link.allowDownload),
  };
}

type ViewDocAccessParams = {
  link: LinkForAsset;
  documentId: string;
  isPreview: boolean;
  downloadOnly: boolean;
  sourceLinkId?: string | null | undefined;
  uploadedByViewerId?: string | null | undefined;
  viewerId?: string | null | undefined;
};

/** `null` when a room link is asked for a document that is not placed in its room. */
async function resolveViewDocAccess(
  params: ViewDocAccessParams,
): Promise<ViewDocAccess | null> {
  const { link, documentId, isPreview, downloadOnly } = params;
  if (link.linkType === "FILE_REQUEST_LINK") {
    // Visitors see only their own uploads; ownerless ones only in team preview.
    const owner = params.uploadedByViewerId;
    if (
      params.sourceLinkId !== link.id ||
      (owner ? owner !== params.viewerId : !isPreview)
    ) {
      return { canView: false, canDownload: false };
    }
    return linkLevelAccess(link, isPreview);
  }
  if (link.linkType === "DATAROOM_LINK" && link.dataRoomId) {
    await assertLinkGroupAvailable(link);
    const enforcement = await loadDocEnforcementFlags(db, {
      dataRoomId: link.dataRoomId,
      documentId,
      linkId: link.id,
      audienceType: link.audienceType,
      groupId: link.audienceType === "GROUP" ? link.groupId : null,
      linkAllowDownload: link.allowDownload ?? false,
      downloadOnly,
      isPreview,
      organizationId: link.organizationId,
      viewerId: params.viewerId ?? null,
    });
    return enforcement.placed ? enforcement.effective : null;
  }
  if (link.linkType === "DATAROOM_LINK") {
    // Fail closed: a room link with no room would fall through to
    // link-level access to any document in the org.
    return { canView: false, canDownload: false };
  }
  return linkLevelAccess(link, isPreview);
}

/** The link's own agreement: attachment IS the grant. Granular rows may hide the terms file,
 * but that must never brick the gate — viewers must read terms to accept. Downloads follow granular. */
export async function resolveAgreementAccess(
  params: Pick<
    ViewDocAccessParams,
    "link" | "documentId" | "isPreview" | "downloadOnly" | "viewerId"
  >,
): Promise<ViewDocAccess> {
  const placed =
    params.link.linkType === "DATAROOM_LINK"
      ? await resolveViewDocAccess(params)
      : null;
  if (placed && !placed.canView) {
    return { ...placed, canView: true };
  }
  return placed ?? linkLevelAccess(params.link, params.isPreview);
}

export async function assertViewDocAccess(
  params: ViewDocAccessParams,
): Promise<ViewDocAccess> {
  const effective = await resolveViewDocAccess(params);
  if (!effective) {
    throw new ApiError({
      code: "forbidden",
      message: "Document is not in this dataroom",
    });
  }
  if (!effective.canView) {
    throw new ApiError({
      code: "forbidden",
      message: "You don't have permission to access this content.",
    });
  }
  return effective;
}
