import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { db, eq } from "@hvelv/db";

import { getServerSession } from "@/features/auth/server";
import { isFileAllowedByExtensions, planExtensions } from "@/features/billing";
import {
  assertUploadSizeAllowed,
  featureAllowed,
  getOrgPlanKey,
} from "@/features/billing/server";
import {
  ownerUserIdFromEmail,
  ownerUserIdFromSession,
} from "@/features/sharing/server/file-requests/destination/access/documentOwner";
import { assertViewerLinkQuota } from "@/features/sharing/server/file-requests/destination/access/viewerQuotas";
import { getDefaultOwnerId } from "@/features/sharing/server/file-requests/destination/folders/defaultOwnerId";
import {
  isDataRoomInOrganization,
  isRoomFolderInRoom,
} from "@/features/sharing/server/file-requests/destination/folders/validateDest";
import { cachedTusLink } from "@/features/sharing/server/file-requests/uploads/cachedTusLink";
import {
  parseParentNodeIdInput,
  resolvePendingFileUpdate,
} from "@/features/sharing/server/file-requests/uploads/tusMeta";
import {
  toUploadLink,
  type FileRequestUploadContext,
} from "@/features/sharing/server/file-requests/uploads/uploadSharedHelpers";
import {
  destFolderIdFromLink,
  normalizeFolderId,
} from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import {
  isViewerUploadLink,
  normalizeManagePerms,
} from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";
import {
  canCollectUpload,
  isLinkPreview,
  resolveUploadVisitor,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { getFileCategoryFromMime } from "@/lib/constants/fileTypes";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { normalizeRelativeFolderPath } from "@/lib/utils/upload/paths";
import { validateUpload } from "@/lib/utils/upload/uppyLimits";

import { resolveViewerTargetParent } from "./uploadBootstrap";
import {
  msgCollectAuth,
  msgCollectSession,
  msgDataroomAuth,
  msgPreviewUpload,
  PLAN_FILE_BLOCKED,
  type FileCheck,
  type ValidatedLink,
} from "./uploadSharedTypes";

// Server re-checks plan gate; direct TUS bypasses client.
async function assertPlanFileAllowed(
  organizationId: string,
  fileName: string,
  contentType?: string | null,
): Promise<
  | {
      ok: true;
    }
  | {
      ok: false;
      response: NextResponse;
    }
> {
  const allowed = planExtensions(await getOrgPlanKey(organizationId));
  if (
    isFileAllowedByExtensions({ name: fileName, type: contentType }, allowed)
  ) {
    return { ok: true };
  }
  return {
    ok: false,
    response: handleAndReturnError(
      new ApiError({
        status: 403,
        code: "plan_file_blocked",
        message: PLAN_FILE_BLOCKED,
      }),
    ),
  };
}

async function validateLinkForUpload(
  request: NextRequest,
  linkId: string,
): Promise<
  | ValidatedLink
  | {
      response: NextResponse;
    }
> {
  const link = await cachedTusLink(linkId);
  if (!link?.organization) {
    return {
      response: handleAndReturnError(
        new ApiError({ status: 404, code: "not_found", message: "Not found" }),
      ),
    };
  }
  const validatedLink = {
    ...link,
    organizationId: link.organizationId,
    organization: link.organization,
  };
  if (link.linkType === "DATAROOM_LINK") {
    if (!link.dataRoomId) {
      return {
        response: handleAndReturnError(
          new ApiError({
            status: 404,
            code: "not_found",
            message: "Not found",
          }),
        ),
      };
    }
    // Uploads tab needs viewerUploadEnabled; task uploads need a section.
    if (!link.viewerUploadEnabled) {
      const { linkHasSection } = await import("@/features/datarooms/server");
      if (!(await linkHasSection(link.id))) {
        return {
          response: handleAndReturnError(
            new ApiError({
              status: 404,
              code: "not_found",
              message: "Not found",
            }),
          ),
        };
      }
    }
  }
  if (
    !link.isActive ||
    link.isArchived ||
    link.dataRoom?.isArchived ||
    (link.domainId &&
      (!link.domain || link.domain.archived || !link.domain.verified))
  ) {
    return {
      response: handleAndReturnError(
        new ApiError({ status: 404, code: "not_found", message: "Not found" }),
      ),
    };
  }
  if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
    return {
      response: handleAndReturnError(
        new ApiError({ status: 410, code: "gone", message: "Link expired" }),
      ),
    };
  }
  // Uploads were enabled at creation; re-assert so a downgrade stops them.
  if (!(await featureAllowed(link.organizationId, "collect"))) {
    return {
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "plan_gate",
          message: "Uploads are not available on this plan.",
        }),
      ),
    };
  }
  if (isLinkPreview(request, link.id)) {
    return {
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "preview_forbidden",
          message: msgPreviewUpload,
        }),
      ),
    };
  }
  if (!link.emailAuthenticated) {
    return {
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
  const workspaceSession = await getServerSession();
  // Session already passed password / allow-deny; trust visitor identity here.
  const visitor = await resolveUploadVisitor({
    request,
    link: toUploadLink(validatedLink),
    workspaceSession,
  });
  // Email + view + viewerId (ownership and my-uploads need viewerId).
  if (!canCollectUpload(visitor) || !visitor.viewerId?.trim()) {
    const isCollect = link.linkType === "FILE_REQUEST_LINK";
    const error = isCollect
      ? visitor.email?.trim()
        ? msgCollectSession
        : msgCollectAuth
      : msgDataroomAuth;
    return {
      response: handleAndReturnError(
        new ApiError({ status: 401, code: "unauthorized", message: error }),
      ),
    };
  }
  return {
    link: validatedLink,
    visitor,
  };
}

export async function resolveUploadOwner(
  organizationId: string,
  ctxOwnerId: string | null,
  uploadedByViewerId: string | null | undefined,
): Promise<{
  documentOwnerUserId: string | null;
  viewerEmail: string | null;
}> {
  // Viewer identity and ownership are independent: dropping email when an owner id is
  // supplied leaves recipients unattributed.
  let viewerEmail: string | null = null;
  if (uploadedByViewerId) {
    const viewer = await db.query.Viewer.findFirst({
      columns: { email: true },
      where: { id: uploadedByViewerId, organizationId },
    });
    const email = viewer?.email.trim() ?? "";
    viewerEmail = email.length > 0 ? email : null;
  }
  return {
    documentOwnerUserId:
      ctxOwnerId ??
      (viewerEmail
        ? await ownerUserIdFromEmail(organizationId, viewerEmail)
        : null),
    viewerEmail,
  };
}

export async function validateTusCreate(
  request: NextRequest,
  input: {
    linkId: string;
    replaceDocumentId?: string | null | undefined;
    updateMode?: "replace" | "version" | null | undefined;
    relativePath?: string | null | undefined;
    targetParentId?: string | null | undefined;
    boardItemId?: string | null | undefined;
    fileName?: string | null | undefined;
  },
): Promise<
  | (ValidatedLink & {
      ok: true;
      replaceDocumentId: string | null;
      updateMode: "replace" | "version" | null;
      targetParentId: string | null;
      relativePath: string | null;
      boardItemId: string | null;
      requestDestFolderId: string | null;
    })
  | {
      ok: false;
      response: NextResponse;
    }
> {
  const { linkId } = input;
  const validated = await validateLinkForUpload(request, linkId);
  if ("response" in validated) {
    return { ok: false, response: validated.response };
  }
  const { replaceDocumentId, updateMode } = resolvePendingFileUpdate({
    replaceDocumentId: input.replaceDocumentId,
    updateMode: input.updateMode,
  });
  const relativePath = input.relativePath?.trim() || null;
  const boardItemIdRaw = input.boardItemId?.trim() || null;
  if (
    validated.link.linkType === "DATAROOM_LINK" &&
    !validated.link.viewerUploadEnabled &&
    !boardItemIdRaw &&
    !replaceDocumentId
  ) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 400,
          code: "request_required",
          message: "A request item is required for this upload.",
        }),
      ),
    };
  }
  let boardItemId: string | null = null;
  let requestDestFolderId: string | null | undefined;
  if (boardItemIdRaw && !replaceDocumentId) {
    if (!validated.link.dataRoomId) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Request uploads require a dataroom destination.",
          }),
        ),
      };
    }
    const { loadUploadTarget } = await import("@/features/datarooms/server");
    const target = await loadUploadTarget({
      boardItemId: boardItemIdRaw,
      dataRoomId: validated.link.dataRoomId,
      linkId: validated.link.id,
      viewerId: validated.visitor.viewerId ?? undefined,
    });
    if (!target.ok) {
      const status =
        target.code === "request_closed" ||
        target.code === "request_past_due" ||
        target.code === "request_already_submitted"
          ? 409
          : 400;
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status,
            code: target.code,
            message: target.message,
          }),
        ),
      };
    }
    boardItemId = target.target.itemId;
    requestDestFolderId = target.target.uploadNodeId;
  }
  if (replaceDocumentId && updateMode) {
    if (!isViewerUploadLink(validated.link)) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 403,
            code: "replace_not_allowed",
            message: "Updating uploads is not supported on this link.",
          }),
        ),
      };
    }
    if (normalizeRelativeFolderPath(relativePath)) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Folder paths are not allowed when updating a file.",
          }),
        ),
      };
    }
    const { assertViewerManage } =
      await import("@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth");
    const auth = await assertViewerManage({
      request,
      linkId,
      operation: updateMode,
      documentId: replaceDocumentId,
    });
    if (!auth.ok) {
      return { ok: false, response: auth.response };
    }
  } else if (
    isViewerUploadLink(validated.link) &&
    normalizeRelativeFolderPath(relativePath) &&
    !validated.link.viewerFolderUploadEnabled
  ) {
    // Fail fast at create (finish re-enforces from pending-bound path).
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 403,
          code: "folder_upload_not_allowed",
          message: "Folder uploads are not enabled for this link.",
        }),
      ),
    };
  }
  // Plan file types fail fast at create (finish re-checks).
  const createFileName = input.fileName?.trim() || null;
  if (createFileName) {
    const planGate = await assertPlanFileAllowed(
      validated.link.organizationId,
      createFileName,
    );
    if (!planGate.ok) return planGate;
  }
  const requestedParent = parseParentNodeIdInput(input.targetParentId ?? "");
  const effectiveParentInput =
    boardItemId != null
      ? (requestedParent ?? requestDestFolderId ?? null)
      : requestedParent;
  const targetParentId = await resolveViewerTargetParent(
    boardItemId != null
      ? {
          ...validated.link,
          fileRequestDataRoomNodeId: requestDestFolderId ?? null,
          fileRequestNodeId: null,
        }
      : validated.link,
    {
      targetParentId: effectiveParentInput,
      isUpdate: Boolean(replaceDocumentId && updateMode),
      viewerId: validated.visitor.viewerId,
    },
  );
  if ("response" in targetParentId) {
    return { ok: false, response: targetParentId.response };
  }
  const resolvedTargetParent =
    boardItemId != null && !targetParentId.value
      ? (requestDestFolderId ?? null)
      : targetParentId.value;
  if (!replaceDocumentId && validated.visitor.viewerId) {
    const declaredLength = Number(request.headers.get("upload-length") ?? "");
    const quota = await assertViewerLinkQuota({
      organizationId: validated.link.organizationId,
      linkId: validated.link.id,
      viewerId: validated.visitor.viewerId,
      additionalFiles: 1,
      additionalBytes:
        Number.isFinite(declaredLength) && declaredLength > 0
          ? declaredLength
          : 0,
    });
    if (!quota.ok) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 429,
            code: quota.code,
            message: quota.message,
          }),
        ),
      };
    }
  }
  return {
    ok: true,
    link: validated.link,
    visitor: validated.visitor,
    replaceDocumentId,
    updateMode,
    targetParentId: resolvedTargetParent,
    relativePath,
    boardItemId,
    requestDestFolderId:
      boardItemId != null ? (requestDestFolderId ?? null) : null,
  };
}

export async function validateFileRequestUpload(
  request: NextRequest,
  input: {
    linkId: string;
  },
): Promise<
  | {
      ok: true;
      context: FileRequestUploadContext;
    }
  | {
      ok: false;
      response: NextResponse;
    }
> {
  const { linkId } = input;
  const validated = await validateLinkForUpload(request, linkId);
  if ("response" in validated) {
    return { ok: false, response: validated.response };
  }
  const link = validated.link;
  const organizationId = link.organizationId;
  const organization = link.organization;
  const visitor = validated.visitor;
  const visitorEmail = visitor.email?.trim() || null;
  const structuralActorUserId = await getDefaultOwnerId(organizationId);
  if (!structuralActorUserId) {
    return {
      ok: false,
      response: handleAndReturnError(
        new ApiError({
          status: 500,
          code: "internal_error",
          message: "Workspace has no owner",
        }),
      ),
    };
  }
  const session = await getServerSession();
  let documentOwnerUserId: string | null = null;
  if (session?.user.id) {
    documentOwnerUserId = await ownerUserIdFromSession(
      organizationId,
      session.user.id,
    );
  }
  if (!documentOwnerUserId && visitorEmail) {
    documentOwnerUserId = await ownerUserIdFromEmail(
      organizationId,
      visitorEmail,
    );
  }
  const toRoom = Boolean(link.dataRoomId);
  // Root sentinels mean destination root (null).
  const fileRequestNodeId = normalizeFolderId(link.fileRequestNodeId);
  const fileRequestDataRoomNodeId = normalizeFolderId(
    link.fileRequestDataRoomNodeId,
  );
  if (toRoom) {
    const dataRoomId = defined(link.dataRoomId);
    if (fileRequestNodeId) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Invalid link configuration",
          }),
        ),
      };
    }
    const roomOk = await isDataRoomInOrganization(dataRoomId, organizationId);
    if (!roomOk) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 404,
            code: "not_found",
            message: "Data room not found",
          }),
        ),
      };
    }
    if (fileRequestDataRoomNodeId) {
      const folderOk = await isRoomFolderInRoom(
        fileRequestDataRoomNodeId,
        dataRoomId,
      );
      if (!folderOk) {
        return {
          ok: false,
          response: handleAndReturnError(
            new ApiError({
              status: 400,
              code: "bad_request",
              message: "Folder not found",
            }),
          ),
        };
      }
    }
  } else {
    if (fileRequestDataRoomNodeId) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Invalid link configuration",
          }),
        ),
      };
    }
  }
  const destinationFolderId = destFolderIdFromLink({
    dataRoomId: toRoom ? link.dataRoomId : null,
    fileRequestNodeId,
    fileRequestDataRoomNodeId,
  });
  if (!toRoom && destinationFolderId) {
    const folderRow = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, destinationFolderId),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!folderRow) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Folder not found",
          }),
        ),
      };
    }
  }
  const uploadedByViewerId = visitor.viewerId;
  const viewId = visitor.viewId;
  return {
    ok: true,
    context: {
      linkId: link.id,
      link: {
        id: link.id,
        organizationId,
        linkType:
          link.linkType === "DATAROOM_LINK"
            ? "DATAROOM_LINK"
            : "FILE_REQUEST_LINK",
        viewerUploadEnabled: Boolean(link.viewerUploadEnabled),
        dataRoomId: link.dataRoomId,
        fileRequestNodeId,
        fileRequestDataRoomNodeId,
        viewerFolderUploadEnabled: Boolean(link.viewerFolderUploadEnabled),
        viewerManagePermissions: normalizeManagePerms(
          link.viewerManagePermissions,
        ),
        enableNotification: link.enableNotification,
      },
      organization: {
        metadata: organization.metadata,
      },
      structuralActorUserId,
      documentOwnerUserId,
      destinationFolderId,
      toRoom,
      uploadedByViewerId,
      viewId,
      visitor,
      req: request,
      ...(visitorEmail ? { restrictedVerifiedEmail: visitorEmail } : {}),
    },
  };
}

/** Type/size validation shared by create and replace/version finalize. */
export async function validateFileForPlan(
  context: FileRequestUploadContext,
  fileName: string,
  contentType: string,
  fileSize: number,
): Promise<FileCheck> {
  const validation = validateUpload({ name: fileName, type: contentType });
  if (!validation.valid) {
    return {
      ok: false,
      status: 400,
      code: "bad_request",
      message: validation.reason ?? "This file type or size is not supported.",
    };
  }
  const resolvedContentType = validation.normalizedType ?? contentType;
  const planGate = await assertPlanFileAllowed(
    context.link.organizationId,
    fileName,
    resolvedContentType,
  );
  if (!planGate.ok) {
    return {
      ok: false,
      status: 403,
      code: "plan_file_blocked",
      message: PLAN_FILE_BLOCKED,
    };
  }
  // Re-check the current plan max at finish: a downgrade mid-upload must not
  // let the larger file through on the create-time limit.
  try {
    await assertUploadSizeAllowed(context.link.organizationId, fileSize);
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        status: 413,
        code: error.code,
        message: error.message,
      };
    }
    throw error;
  }
  return {
    ok: true,
    contentType: resolvedContentType,
    type: getFileCategoryFromMime(resolvedContentType) || null,
  };
}
