import "server-only";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { db } from "@hvelv/db";

import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams";
import { getTrustedAppOrigin } from "@/features/auth/shared/flows/safeRedirect";
import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import { assertIndexFileExportable } from "@/features/content/server/exports/indexFileLimit";
import { downloadTree } from "@/features/content/server/queries/rooms/dataroomContentTree";
import {
  absoluteOrJoin,
  getSafeSheetName,
  indexColWidths,
  parseIndexFileFormat,
  projectIndexRows,
  resolveIndexFileCols,
} from "@/features/content/shared/exports/indexFileColumns";
import {
  buildIndexRows,
  rebaseVisibleFolderPaths,
} from "@/features/content/shared/exports/indexFileRows";
import { roomIsArchived } from "@/features/datarooms/server/rooms/archiveGate";
import { resolveEffectivePerms } from "@/features/sharing/server/permissions/effectivePerms";
import { resolveTreeVisibility } from "@/features/sharing/server/permissions/linkDownloadPerms";
import { isViewSessionFresh } from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { parseIndexFile } from "@/features/viewer/server/view/schemas/linkDownloadSchema";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { authViewAssetTokens } from "@/lib/api/viewAssetAuth";
import { auditIndexDownloaded } from "@/lib/audit/dataroomIndexAudit";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { safeSheetToCsv } from "@/lib/utils/file/sheets/safeSheetToCsv";

type IndexDownloadView = {
  id: string;
  viewerId: string | null;
  viewerEmail: string | null;
};

function indexDownloadActor(view: IndexDownloadView) {
  return {
    id: view.viewerId || "anonymous",
    name: view.viewerEmail || ANONYMOUS_VIEWER_LABEL,
    email: view.viewerEmail ?? undefined,
    type: "VIEWER" as const,
  };
}

async function uploadIndex(request: NextRequest) {
  try {
    const translate = await serverMsgTranslator();
    await enforcePublicRateLimit({
      request,
      bucket: "links-index-file",
      limit: 10,
      windowSeconds: 60,
    });
    const parsed = parseIndexFile(await readJsonBody(request));
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }
    const {
      linkId,
      viewId,
      assetToken,
      format,
      columns: rawColumns,
    } = parsed.data;

    if (!linkId || !viewId) {
      throw new ApiError({
        code: "bad_request",
        message: "linkId and viewId are required",
      });
    }
    if (!assetToken) {
      throw new ApiError({
        code: "unauthorized",
        message: "assetToken is required",
      });
    }

    const selectedColumns = resolveIndexFileCols(rawColumns);
    if (!selectedColumns) {
      throw new ApiError({
        code: "bad_request",
        message: "columns must include at least one valid column",
      });
    }

    const selectedFormat = parseIndexFileFormat(format);
    const origin = getTrustedAppOrigin();

    let baseUrl: string | null = null;
    const toDocumentUrl = (documentId: string) => {
      if (baseUrl) {
        return `${baseUrl}/document/${documentId}`;
      }
      return `/view/${linkId}/document/${documentId}`;
    };

    const toDataroomUrl = () => baseUrl ?? `/view/${linkId}`;

    const toFolderViewerUrl = (folderId: string) => {
      const base = toDataroomUrl();
      const sep = base.includes("?") ? "&" : "?";
      return `${base}${sep}folder=${encodeURIComponent(folderId)}`;
    };

    const toAbsoluteUrl = (path: string) => absoluteOrJoin(origin, path);

    const viewRow = await db.query.View.findFirst({
      columns: {
        id: true,
        viewedAt: true,
        viewerId: true,
        viewerEmail: true,
        verified: true,
        dataRoomId: true,
        groupId: true,
      },
      where: {
        id: viewId,
        linkId,
        viewType: "DATAROOM_VIEW",
        isArchived: false,
      },
      with: {
        Link: {
          columns: {
            id: true,
            organizationId: true,
            audienceType: true,
            groupId: true,
            expiresAt: true,
            isArchived: true,
            isActive: true,
            enableIndexFile: true,
            domainId: true,
            dataRoomId: true,
            key: true,
          },
          with: {
            Domain: { columns: { archived: true, verified: true } },
          },
        },
        dataRoom: {
          columns: {
            id: true,
            name: true,
            isArchived: true,
            organizationId: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    const view = viewRow
      ? {
          ...viewRow,
          link: viewRow.Link
            ? {
                ...viewRow.Link,
                domain: viewRow.Link.Domain,
              }
            : null,
          dataRoom: viewRow.dataRoom,
        }
      : null;

    if (!view) {
      throw new ApiError({ code: "not_found", message: "View not found" });
    }
    if (!view.link) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
    if (!view.dataRoom) {
      throw new ApiError({ code: "not_found", message: "Dataroom not found" });
    }

    if (view.link.dataRoomId && view.link.dataRoomId !== view.dataRoom.id) {
      throw new ApiError({
        code: "not_found",
        message: "Dataroom does not match this view",
      });
    }
    // Narrow once — closure narrowing doesn't persist into callbacks.
    const link = view.link;

    // Authenticate before reporting link state: otherwise linkId+viewId alone
    // is an oracle for "archived / expired / disabled" vs "bad token".
    if (!isViewSessionFresh(view.viewedAt)) {
      throw new ApiError({
        code: "forbidden",
        message: "View session has expired",
      });
    }
    const assetAuth = await authViewAssetTokens({
      linkId,
      organizationId: view.dataRoom.organizationId,
      assetToken,
      expectedViewId: viewId,
    });
    if (!assetAuth.ok || assetAuth.isPreview || assetAuth.viewId !== viewId) {
      throw new ApiError({
        code: "unauthorized",
        message: "Unauthorized",
      });
    }

    if (!view.link.isActive) {
      throw new ApiError({
        code: "not_found",
        message: "Link is no longer available.",
      });
    }
    if (view.link.isArchived) {
      throw new ApiError({ code: "forbidden", message: "Link is archived" });
    }
    await assertLinkGroupAvailable(view.link);
    // Membership can change after the view token was minted; re-check
    // live group access like the download gate does.
    if (view.link.audienceType === "GROUP") {
      const stillAllowed = await groupAccessStillValid({
        audienceType: view.link.audienceType,
        groupId: view.link.groupId,
        viewerId: view.viewerId,
        organizationId: view.dataRoom.organizationId,
      });
      if (!stillAllowed) {
        throw new ApiError({
          code: "forbidden",
          message: "You don't have permission to access this content.",
        });
      }
    }
    if (view.link.expiresAt && view.link.expiresAt < new Date()) {
      throw new ApiError({ code: "forbidden", message: "Link has expired" });
    }
    if (!view.link.enableIndexFile) {
      throw new ApiError({
        code: "forbidden",
        message: "Index file download is disabled for this link",
      });
    }
    // The flag is only clamped on link writes; a downgrade must not leave
    // existing links serving a paid feature (same gate as the team path).
    await assertFeatureAllowed(
      view.dataRoom.organizationId,
      "indexFile",
      "Index files require the Business Plus plan. Upgrade to generate them.",
    );
    if (
      view.link.domainId &&
      (view.link.domain?.archived || view.link.domain?.verified !== true)
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "Link is no longer available",
      });
    }

    if (roomIsArchived(view.dataRoom)) {
      throw new ApiError({
        code: "not_found",
        message: "Link is no longer available.",
      });
    }

    // URL base from the link itself; never client-chosen.
    if (link.domainId && link.key) {
      const domainRecord = await db.query.Domain.findFirst({
        columns: { slug: true, archived: true },
        where: { id: link.domainId, archived: false, verified: true },
      });
      if (domainRecord?.slug) {
        baseUrl = `https://${domainRecord.slug}/${encodeURIComponent(link.key)}`;
      }
    }

    const tree = await downloadTree(
      view.dataRoom.id,
      view.dataRoom.organizationId,
      view.dataRoom,
    );
    if (!tree) {
      throw new ApiError({ code: "not_found", message: "Dataroom not found" });
    }

    const nodeIds = [
      ...tree.folders.map((f) => f.id),
      ...tree.documents.map((d) => d.id),
    ];
    const perms = await resolveEffectivePerms(db, {
      dataRoomId: tree.id,
      nodeIds,
      linkId: link.id,
      audienceType: view.link.audienceType,
      linkGroupId: view.link.groupId,
      viewGroupId: view.groupId,
      linkAllowDownload: false,
    });
    // Fail closed if a permission row is ever missing (the resolver covers
    // every requested node today): an index must not list what may be hidden.
    const documentCanViewMap = new Map(
      tree.documents.map((d) => [d.id, perms.get(d.id)?.canView ?? false]),
    );
    const folderCanViewMap = new Map(
      tree.folders.map((f) => [f.id, perms.get(f.id)?.canView ?? false]),
    );

    // Nearest-row visibility: hidden folders drop out and their visible
    // descendants re-parent to the nearest visible ancestor (denied
    // ancestor names never render into the index).
    const {
      hiddenIds: hiddenFolderIds,
      effectiveParentId: effectiveFolderParentId,
    } = resolveTreeVisibility(
      tree.folders.map((f) => ({ id: f.id, parentId: f.parentId })),
      folderCanViewMap,
    );
    // Re-parent, then recompute paths from the visible tree: the pre-filter
    // paths still contain hidden ancestors' names.
    const visibleFolders = rebaseVisibleFolderPaths(
      tree.folders
        .filter((folder) => !hiddenFolderIds.has(folder.id))
        .map((folder) => ({
          ...folder,
          parentId: effectiveFolderParentId(folder.parentId),
        })),
    );

    const visibleDocuments = tree.documents
      .filter((doc) => documentCanViewMap.get(doc.id) !== false)
      .map((doc) => ({
        ...doc,
        parentId: effectiveFolderParentId(doc.parentId),
      }));

    const { rows, fileCount, folderCount } = buildIndexRows({
      translate,
      dataroom: tree,
      folders: visibleFolders,
      documents: visibleDocuments.map((doc) => ({
        id: doc.id,
        parentId: doc.parentId,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        document: {
          id: doc.document.id,
          name: doc.document.name,
          updatedAt: doc.document.updatedAt,
          version: doc.document.DocumentVersions[0] ?? null,
        },
      })),
      urls: {
        dataroom: toDataroomUrl(),
        folder: toFolderViewerUrl,
        document: toDocumentUrl,
        absolute: toAbsoluteUrl,
      },
    });
    assertIndexFileExportable({
      rowCount: rows.length,
      fileCount,
      folderCount,
      translate,
    });
    const projectedRows = projectIndexRows(rows, selectedColumns);
    const selectedHeaders = [...selectedColumns];

    const dataroomSlug = tree.name.trim() || "dataroom";

    const emitIndexAudit = () => {
      if (tree.organizationId) {
        auditIndexDownloaded({
          organizationId: tree.organizationId,
          dataRoomId: tree.id,
          actor: indexDownloadActor(view),
          format: selectedFormat,
          columns: selectedColumns,
          viewId: view.id,
          req: request,
        });
      }
    };

    if (selectedFormat === "json") {
      const payload = {
        dataroom: {
          id: tree.id,
          name: tree.name,
        },
        generatedAt: new Date().toISOString(),
        entries: projectedRows,
        note: {
          missingValues: "",
          sizeUnit: "MB",
          onlineLink: origin ? "absolute" : "relative",
        },
      };

      const json = JSON.stringify(payload, null, 2);
      const fileName = `${dataroomSlug}-index.json`;

      emitIndexAudit();
      return new NextResponse(json, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": buildAttachmentDisposition(fileName),
          "Cache-Control": "no-store",
        },
      });
    }

    const sheet = XLSX.utils.json_to_sheet(projectedRows, {
      header: selectedHeaders,
    });
    sheet["!cols"] = indexColWidths(selectedColumns);

    if (selectedFormat === "csv") {
      const csv = safeSheetToCsv(sheet);
      const fileName = `${dataroomSlug}-index.csv`;

      emitIndexAudit();
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": buildAttachmentDisposition(fileName),
          "Cache-Control": "no-store",
        },
      });
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      getSafeSheetName(tree.name, translate),
    );

    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const fileName = `${dataroomSlug}-index.xlsx`;
    const responseBody = buffer as BodyInit;

    emitIndexAudit();
    return new NextResponse(responseBody, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": buildAttachmentDisposition(fileName),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export { uploadIndex };
