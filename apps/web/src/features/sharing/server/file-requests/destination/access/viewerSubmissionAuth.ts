import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";

import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { db, eq, isNull } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server";
import {
  COLLECT_SESSION_COOKIE,
  getCollectSession,
} from "@/features/sharing/server/file-requests/sessions/session";
import {
  hasManagePerm,
  normalizeManagePerms,
  type ManagePerm,
} from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";
import {
  canCollectUpload,
  isLinkPreview,
  policyOk,
  readLinkSession,
  resolveViewViewer,
  viewerLinkAllowed,
  type ViewerSessionLink,
} from "@/features/viewer/server";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

type ManageOperation = "list" | "replace" | "version" | "delete" | "rename";
type ManageWrite = "replace" | "version" | "delete";
function isManageWrite(operation: ManageOperation): operation is ManageWrite {
  return (
    operation === "replace" || operation === "version" || operation === "delete"
  );
}
type ManageLink = {
  id: string;
  organizationId: string;
  linkType: string;
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  viewerManagePermissions: ManagePerm[];
  viewerUploadEnabled: boolean;
  dataRoomId: string | null;
  fileRequestNodeId: string | null;
  fileRequestDataRoomNodeId: string | null;
  viewerFolderUploadEnabled: boolean;
  enableNotification: boolean | null;
  emailAuthenticated: boolean;
} & ViewerSessionLink;
type OwnedDocument = {
  id: string;
  name: string;
  parentId: string | null;
  isAgreement: boolean;
  contentType: string | null;
  type: string | null;
  fileSize: number | null;
};
type ManageAuthOk = {
  ok: true;
  link: ManageLink;
  viewerId: string;
  viewId: string;
  email: string;
  document?: OwnedDocument | undefined;
};
type ManageAuthFail = {
  ok: false;
  response: NextResponse;
};
const LINK_COLS = {
  id: true,
  organizationId: true,
  linkType: true,
  isActive: true,
  isArchived: true,
  expiresAt: true,
  viewerManagePermissions: true,
  viewerUploadEnabled: true,
  dataRoomId: true,
  documentId: true,
  domainId: true,
  audienceType: true,
  groupId: true,
  fileRequestNodeId: true,
  fileRequestDataRoomNodeId: true,
  viewerFolderUploadEnabled: true,
  enableNotification: true,
  emailAuthenticated: true,
  password: true,
  emailProtected: true,
  enableAgreement: true,
  agreementDocumentId: true,
  enableAllowList: true,
  enableDenyList: true,
  allowList: true,
  denyList: true,
} as const;
async function loadManageLink(linkId: string): Promise<ManageLink | null> {
  const link = await db.query.Link.findFirst({
    columns: LINK_COLS,
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, linkId),
          orAll(
            eq(t.linkType, "FILE_REQUEST_LINK"),
            eq(t.linkType, "DATAROOM_LINK"),
          ),
        ),
    },
    with: {
      Domain: { columns: { archived: true, verified: true } },
      dataRoom: { columns: { isArchived: true } },
      ViewerGroup: { columns: { allowForEveryone: true } },
      document_agreementDocumentId: {
        columns: { id: true },
        with: {
          DocumentVersions: {
            columns: { id: true },
            where: { isPrimary: true },
            limit: 1,
          },
        },
      },
    },
  });
  if (!link?.organizationId) return null;
  if (link.linkType === "DATAROOM_LINK" && !link.viewerUploadEnabled) {
    const { linkHasSection } = await import("@/features/datarooms/server");
    if (!(await linkHasSection(linkId))) return null;
  }
  return {
    id: link.id,
    organizationId: link.organizationId,
    linkType: link.linkType,
    isActive: link.isActive,
    isArchived: link.isArchived,
    expiresAt: link.expiresAt,
    viewerManagePermissions: normalizeManagePerms(link.viewerManagePermissions),
    viewerUploadEnabled: Boolean(link.viewerUploadEnabled),
    dataRoomId: link.dataRoomId,
    documentId: link.documentId,
    domainId: link.domainId,
    domain: link.Domain,
    dataRoom: link.dataRoom,
    audienceType: link.audienceType,
    groupId: link.groupId,
    agreementDocumentVersionId:
      link.document_agreementDocumentId?.DocumentVersions[0]?.id ?? null,
    fileRequestNodeId: link.fileRequestNodeId,
    fileRequestDataRoomNodeId: link.fileRequestDataRoomNodeId,
    viewerFolderUploadEnabled: Boolean(link.viewerFolderUploadEnabled),
    enableNotification: link.enableNotification,
    emailAuthenticated: Boolean(link.emailAuthenticated),
    password: link.password,
    emailProtected: link.emailProtected,
    enableAgreement: link.enableAgreement,
    agreementDocumentId: link.agreementDocumentId,
    enableAllowList: link.enableAllowList,
    enableDenyList: link.enableDenyList,
    groupAllowForEveryone: link.ViewerGroup?.allowForEveryone ?? null,
    allowList: link.allowList,
    denyList: link.denyList,
  };
}
async function assertLinkOk(link: ManageLink): Promise<ManageAuthFail | null> {
  if (
    !link.isActive ||
    link.isArchived ||
    link.dataRoom?.isArchived ||
    (link.domainId &&
      (!link.domain || link.domain.archived || !link.domain.verified))
  ) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({ status: 404, code: "not_found", message: "Not found" }),
      ),
    };
  }
  if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({ status: 410, code: "gone", message: "Link expired" }),
      ),
    };
  }
  // Stored at creation; re-assert so a downgrade stops uploads.
  if (!(await featureAllowed(link.organizationId, "collect"))) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "plan_gate",
          message: "Uploads are not available on this plan.",
        }),
      ),
    };
  }
  return null;
}
async function resolveVisitor(
  request: NextRequest,
  link: ManageLink,
  strictIp: boolean,
): Promise<
  | {
      ok: true;
      viewerId: string;
      viewId: string;
      email: string;
    }
  | ManageAuthFail
> {
  if (isLinkPreview(request, link.id)) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "preview_forbidden",
          message: "This action is disabled in link preview.",
        }),
      ),
    };
  }
  if (link.linkType === "DATAROOM_LINK") {
    const session = await readLinkSession({
      request,
      cookieName: DATAROOM_SESSION_COOKIE,
      getSession: getDataroomSession,
      link: {
        id: link.id,
        organizationId: link.organizationId,
        dataRoomId: link.dataRoomId,
      },
      ipMismatch: strictIp ? "reject" : "log",
    });
    // A policy change (password, allow list, agreement) ends the session.
    if (!session || !policyOk(session, link)) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 401,
            code: "unauthorized",
            message: "Open this link and verify your email before continuing.",
          }),
        ),
      };
    }
    const email = session.email?.trim() || null;
    let viewerId = session.viewerId?.trim() || null;
    const viewId = session.viewId?.trim() || null;
    if (email && !viewerId) {
      const { viewer } = await resolveViewViewer({
        organizationId: link.organizationId,
        email,
        verified: true,
        session: null,
        sessionViewerId: null,
      });
      viewerId = viewer?.id ?? null;
    }
    if (
      !canCollectUpload({ email, viewerId, viewId }) ||
      !viewerId ||
      !viewId ||
      !(await viewerLinkAllowed(link, viewerId))
    ) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 401,
            code: "unauthorized",
            message: "Open this link and verify your email before continuing.",
          }),
        ),
      };
    }
    return { ok: true, viewerId, viewId, email: defined(email) };
  }
  const session = await readLinkSession({
    request,
    cookieName: COLLECT_SESSION_COOKIE,
    getSession: getCollectSession,
    link: { id: link.id, organizationId: link.organizationId },
    ipMismatch: strictIp ? "reject" : "log",
  });
  if (!session || !policyOk(session, link)) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 401,
          code: "unauthorized",
          message:
            "Open this collect link and verify your email before continuing.",
        }),
      ),
    };
  }
  const visitor = {
    email: session.email?.trim() || null,
    viewerId: session.viewerId?.trim() || null,
    viewId: session.viewId?.trim() || null,
  };
  if (
    !canCollectUpload(visitor) ||
    !visitor.viewerId ||
    !(await viewerLinkAllowed(link, visitor.viewerId))
  ) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 401,
          code: "unauthorized",
          message:
            "Open this collect link and verify your email before continuing.",
        }),
      ),
    };
  }
  return {
    ok: true,
    viewerId: visitor.viewerId,
    viewId: defined(visitor.viewId),
    email: defined(visitor.email),
  };
}
/** Active doc owned by this viewer on this collect. */
export async function loadOwnedDoc(
  link: Pick<ManageLink, "id" | "organizationId">,
  viewerId: string,
  documentId: string,
  /** Link space first - room-dest docs live in DATAROOM, not LIBRARY. */
  dataRoomId?: string | null,
): Promise<OwnedDocument | null> {
  const document = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      isAgreement: true,
      contentType: true,
      type: true,
      fileSize: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, documentId),
          eq(t.organizationId, link.organizationId),
          eq(t.sourceLinkId, link.id),
          eq(t.uploadedByViewerId, viewerId),
          eq(t.status, "active"),
          isNull(t.deletedAt),
        ),
    },
  });
  if (!document) return null;
  // Live placements only: a trashed node must not supply the parent scope.
  // Null parentId (no live placements) is handled downstream as root scope.
  const placements = await db.query.node.findMany({
    columns: { parentId: true, spaceType: true, dataRoomId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, document.id),
          eq(t.organizationId, link.organizationId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
    orderBy: { id: "asc" },
  });
  const preferred =
    dataRoomId != null && dataRoomId !== ""
      ? (placements.find(
          (placement) =>
            placement.spaceType === "DATAROOM" &&
            placement.dataRoomId === dataRoomId,
        ) ??
        placements.find((placement) => placement.spaceType === "LIBRARY") ??
        placements[0])
      : (placements.find((placement) => placement.spaceType === "LIBRARY") ??
        placements.find((placement) => placement.spaceType === "DATAROOM") ??
        placements[0]);
  return { ...document, parentId: preferred?.parentId ?? null };
}
/** Blocks viewer mutations of task-bound submissions under review (or
 * already approved) — delete/rename/move must not change what the
 * reviewer is about to publish. Returns the conflict, or null to proceed. */
export async function submissionReviewBlock(
  documentId: string,
  action: "delete" | "rename" | "move",
): Promise<ApiError | null> {
  const { submissionForDocument } = await import("@/features/datarooms/server");
  const bound = await submissionForDocument(documentId);
  if (bound?.status === "APPROVED" || bound?.status === "PENDING_REVIEW") {
    const verb =
      action === "delete"
        ? "deleting"
        : action === "rename"
          ? "renaming"
          : "moving";
    return new ApiError({
      code: "conflict",
      message:
        bound.status === "APPROVED"
          ? `This file was already approved. Ask the firm to reject it before ${verb}.`
          : "Your file is awaiting review.",
    });
  }
  return null;
}

export async function assertViewerManage(input: {
  request: NextRequest;
  linkId: string;
  operation: ManageOperation;
  documentId?: string | undefined;
}): Promise<ManageAuthOk | ManageAuthFail> {
  const { request, linkId, operation, documentId } = input;
  const link = await loadManageLink(linkId);
  if (!link) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({ status: 404, code: "not_found", message: "Not found" }),
      ),
    };
  }
  const linkFail = await assertLinkOk(link);
  if (linkFail) return linkFail;
  // Managing submissions (replace/version/delete) is its own paid
  // capability; reads/lists/downloads stay available after a downgrade.
  if (
    isManageWrite(operation) &&
    !(await featureAllowed(link.organizationId, "viewerManagedUploads"))
  ) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "plan_gate",
          message: "Managing uploads is not available on this plan.",
        }),
      ),
    };
  }
  const permissions = link.viewerManagePermissions;
  if (isManageWrite(operation) && !hasManagePerm(permissions, operation)) {
    const messages = {
      replace: "Replacing uploads is not enabled for this link.",
      version: "Version updates are not enabled for this link.",
      delete: "Deleting uploads is not enabled for this link.",
    } as const;
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: `${operation}_not_allowed`,
          message: messages[operation],
        }),
      ),
    };
  }
  if (!link.emailAuthenticated) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "email_auth_required",
          message:
            link.linkType === "DATAROOM_LINK"
              ? "Email authentication is required for uploads on this link."
              : "Email authentication is required for this collect link.",
        }),
      ),
    };
  }
  const visitor = await resolveVisitor(request, link, isManageWrite(operation));
  if (!visitor.ok) return visitor;
  if (!documentId) {
    return {
      ok: true,
      link,
      viewerId: visitor.viewerId,
      viewId: visitor.viewId,
      email: visitor.email,
    };
  }
  const document = await loadOwnedDoc(
    link,
    visitor.viewerId,
    documentId,
    link.dataRoomId,
  );
  // Agreements are never viewer-manageable.
  if (!document || document.isAgreement) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Document not found",
        }),
      ),
    };
  }
  return {
    ok: true,
    link,
    viewerId: visitor.viewerId,
    viewId: visitor.viewId,
    email: visitor.email,
    document,
  };
}
