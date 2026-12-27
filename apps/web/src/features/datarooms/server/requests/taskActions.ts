import "server-only";

import { db } from "@hvelv/db";

import {
  canViewerAct,
  effectiveRequestStatus,
  type RequestStatus,
} from "@/features/datarooms/schemas/requests";
import {
  loadLinkBoardItem,
  type BoardItem,
} from "@/features/datarooms/server/requests/loadLinkBoardItem";
import { loadDocEnforcementFlags } from "@/features/sharing/server";
import { ApiError } from "@/lib/api/errors";
import {
  BROWSER_PRESIGN_TTL_SEC,
  getSignedDownloadUrl,
} from "@/lib/storage/signedUrl";
import { targetForVersionRow, versionS3Key } from "@/lib/storage/versionKey";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";

type Fail = { ok: false; code: string; message: string };

async function loadSectionItem(input: {
  boardItemId: string;
  dataRoomId: string;
  linkId: string;
}): Promise<
  { ok: true; item: BoardItem; requestStatus: RequestStatus } | Fail
> {
  const loaded = await loadLinkBoardItem(input);
  if (!loaded.ok) return loaded;

  const item = loaded.item;
  const requestStatus = effectiveRequestStatus(item.requestStatus);
  const act = canViewerAct({
    requestStatus,
    dueAt: item.dueAt,
  });
  if (!act.ok) {
    return {
      ok: false,
      code: act.code,
      message: act.message,
    };
  }

  return { ok: true, item, requestStatus };
}

export async function resolveTaskLink(input: {
  boardItemId: string;
  dataRoomId: string;
  linkId: string;
}): Promise<
  | {
      ok: true;
      itemId: string;
      title: string;
      linkName: string;
      linkUrl: string;
    }
  | Fail
> {
  const loaded = await loadSectionItem(input);
  if (!loaded.ok) return loaded;

  const item = loaded.item;
  const action = item.dataRoomBoardItemActions[0];
  if (!action || action.type !== "LINK" || !action.linkUrl?.trim()) {
    return {
      ok: false,
      code: "request_not_link",
      message: "This task is not a link action.",
    };
  }

  return {
    ok: true,
    itemId: item.id,
    title: item.title,
    linkName: action.linkName?.trim() || "Open link",
    linkUrl: action.linkUrl.trim(),
  };
}

export async function resolveTaskDownload(input: {
  boardItemId: string;
  dataRoomId: string;
  linkId: string;
  organizationId: string;
  viewerId?: string | null | undefined;
}): Promise<
  | {
      ok: true;
      itemId: string;
      title: string;
      documentId: string;
      /** The document's display name; the audit target must not show a file name. */
      documentName: string;
      /** Name of the bytes being served (the primary version). */
      fileName: string;
      downloadUrl: string;
    }
  | Fail
> {
  const loaded = await loadSectionItem(input);
  if (!loaded.ok) return loaded;

  const item = loaded.item;
  const action = item.dataRoomBoardItemActions[0];
  if (!action || action.type !== "FILE_DOWNLOAD" || !action.documentId) {
    return {
      ok: false,
      code: "request_not_download",
      message: "This task is not a download action.",
    };
  }

  const doc = action.document;
  if (!doc || doc.status !== "active" || doc.deletedAt != null) {
    return {
      ok: false,
      code: "document_missing",
      message: "The download file is no longer available.",
    };
  }
  if (doc.organizationId !== input.organizationId) {
    return {
      ok: false,
      code: "forbidden",
      message: "Document does not belong to this workspace.",
    };
  }

  // Placement was validated at configure time; re-check at serve time so a
  // document removed from the room (or whose placement was trashed) stops
  // being downloadable by link viewers.
  const placement = await db.query.node.findFirst({
    columns: { id: true },
    where: {
      documentId: doc.id,
      dataRoomId: input.dataRoomId,
      organizationId: input.organizationId,
      spaceType: "DATAROOM",
      nodeType: "DOCUMENT",
      status: "active",
    },
  });
  if (!placement) {
    return {
      ok: false,
      code: "document_missing",
      message: "The download file is no longer available.",
    };
  }

  // Same effective-permission gate as single download: a task handing out
  // a file must not bypass per-node LINK/GROUP grants, the link's global
  // download toggle, or download-only semantics.
  const link = await db.query.Link.findFirst({
    columns: {
      audienceType: true,
      groupId: true,
      allowDownload: true,
      enableWatermark: true,
      watermarkConfigJson: true,
    },
    // A relation belongs in `with`, not `columns` (Drizzle throws at runtime).
    with: {
      watermarkConfig: { columns: { watermarkConfig: true } },
    },
    where: { id: input.linkId, organizationId: input.organizationId },
  });
  if (!link) {
    return {
      ok: false,
      code: "forbidden",
      message: "You don't have permission to access this content.",
    };
  }
  const effectiveGroupId =
    link.audienceType === "GROUP" && link.groupId ? link.groupId : undefined;
  const enforcement = await loadDocEnforcementFlags(db, {
    dataRoomId: input.dataRoomId,
    documentId: doc.id,
    linkId: input.linkId,
    audienceType: link.audienceType,
    groupId: effectiveGroupId ?? null,
    linkAllowDownload: link.allowDownload === true,
    downloadOnly: doc.downloadOnly,
    organizationId: input.organizationId,
    viewerId: input.viewerId,
  });
  if (
    !enforcement.placed ||
    !enforcement.effective.canView ||
    !enforcement.effective.canDownload
  ) {
    return {
      ok: false,
      code: "forbidden",
      message: "You don't have permission to access this content.",
    };
  }

  // Presigned URLs cannot be watermark-stamped, so fail closed:
  // never serve clean bytes when download stamping is on.
  if (link.enableWatermark) {
    const watermarkConfig = validateWatermarkConfig(link);
    if (watermarkConfig.applyOn !== "view") {
      return {
        ok: false,
        code: "bad_request",
        message:
          "This file type can't be watermarked. Please contact the owner who shared this link.",
      };
    }
  }

  const version = doc.DocumentVersions[0];
  if (!version) {
    return {
      ok: false,
      code: "document_missing",
      message: "The download file is no longer available.",
    };
  }

  let fileKey: string;
  try {
    fileKey = versionS3Key(version, input.organizationId);
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message };
    }
    throw error;
  }

  const fileName = version.originalFileName || doc.name;
  const stampedTarget = targetForVersionRow(version);
  const downloadUrl = await getSignedDownloadUrl(
    fileKey,
    input.organizationId,
    BROWSER_PRESIGN_TTL_SEC,
    {
      asAttachment: { filename: fileName },
      ...(stampedTarget ? { target: stampedTarget } : {}),
    },
  );

  return {
    ok: true,
    itemId: item.id,
    title: item.title,
    documentId: doc.id,
    documentName: doc.name,
    fileName,
    downloadUrl,
  };
}
