import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import type { ManagePerm } from "@/features/sharing/shared/file-requests/permissions/managePerms";
import type { UploadLink, UploadVisitor } from "@/features/viewer/server";
import {
  trackLinkUploadNotify,
  type UploadBatchOperation,
} from "@/lib/emails/uploadBatch";
import type { JsonObject } from "@/lib/types/jsonValue";

import type { TusLink } from "./cachedTusLink";

export type FileRequestUploadContext = {
  linkId: string;
  link: {
    id: string;
    organizationId: string;
    linkType: "FILE_REQUEST_LINK" | "DATAROOM_LINK";
    viewerUploadEnabled: boolean;
    dataRoomId: string | null;
    fileRequestNodeId: string | null;
    fileRequestDataRoomNodeId: string | null;
    viewerFolderUploadEnabled: boolean;
    viewerManagePermissions: ManagePerm[];
    enableNotification: boolean | null;
  };
  organization: {
    metadata: string | JsonObject | null | undefined;
  };
  structuralActorUserId: string;
  documentOwnerUserId: string | null;
  destinationFolderId: string | null;
  toRoom: boolean;
  restrictedVerifiedEmail?: string | null | undefined;
  uploadedByViewerId: string | null;
  viewId?: string | null | undefined;
  visitor?: UploadVisitor | undefined;
  req?: NextRequest | undefined;
};

export async function viewerNameFromView(
  viewId: string | null | undefined,
  linkId: string,
): Promise<string | null> {
  if (!viewId) return null;
  const view = await db.query.View.findFirst({
    columns: { viewerName: true },
    where: { id: viewId, linkId },
  });
  const name = view?.viewerName?.trim() ?? "";
  return name.length > 0 ? name : null;
}

export async function trackFileRequestUpload(
  context: FileRequestUploadContext,
  input: {
    batchId: string;
    documentId: string;
    documentName: string;
    viewerEmail?: string | null | undefined;
    viewerName?: string | null | undefined;
    viewerId?: string | null | undefined;
    operation?: UploadBatchOperation | undefined;
    requestTitle?: string | null | undefined;
  },
): Promise<void> {
  try {
    await trackLinkUploadNotify({
      enableNotification: context.link.enableNotification,
      linkId: context.link.id,
      organizationId: context.link.organizationId,
      batchId: input.batchId,
      documentId: input.documentId,
      documentName: input.documentName,
      viewerEmail: input.viewerEmail,
      viewerName: input.viewerName,
      viewerId: input.viewerId ?? context.uploadedByViewerId ?? null,
      operation: input.operation,
      requestTitle: input.requestTitle,
    });
  } catch (error) {
    console.error(
      `Failed to track ${input.operation ?? "create"} notification:`,
      error,
    );
  }
}

export function toUploadLink(
  link: Pick<
    TusLink,
    | "id"
    | "linkType"
    | "dataRoomId"
    | "documentId"
    | "domainId"
    | "audienceType"
    | "groupId"
    | "isActive"
    | "isArchived"
    | "expiresAt"
    | "domain"
    | "dataRoom"
    | "agreementDocumentVersionId"
    | "password"
    | "emailProtected"
    | "emailAuthenticated"
    | "enableAgreement"
    | "agreementDocumentId"
    | "enableAllowList"
    | "enableDenyList"
    | "groupAllowForEveryone"
    | "allowList"
    | "denyList"
  > & {
    organizationId: string;
  },
): UploadLink {
  return {
    id: link.id,
    organizationId: link.organizationId,
    linkType:
      link.linkType === "DATAROOM_LINK" ? "DATAROOM_LINK" : "FILE_REQUEST_LINK",
    dataRoomId: link.dataRoomId,
    documentId: link.documentId,
    domainId: link.domainId,
    domain: link.domain,
    dataRoom: link.dataRoom,
    audienceType: link.audienceType,
    groupId: link.groupId,
    isActive: link.isActive,
    isArchived: link.isArchived,
    expiresAt: link.expiresAt,
    agreementDocumentVersionId: link.agreementDocumentVersionId,
    password: link.password,
    emailProtected: link.emailProtected,
    emailAuthenticated: link.emailAuthenticated,
    enableAgreement: link.enableAgreement,
    agreementDocumentId: link.agreementDocumentId,
    enableAllowList: link.enableAllowList,
    enableDenyList: link.enableDenyList,
    groupAllowForEveryone: link.groupAllowForEveryone,
    allowList: link.allowList,
    denyList: link.denyList,
  };
}
