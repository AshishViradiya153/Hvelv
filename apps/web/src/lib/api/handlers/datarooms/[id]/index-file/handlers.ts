import { db, type MemberRole } from "@hvelv/db";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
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
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { apiActor } from "@/lib/audit/auditActor";
import { auditIndexDownloaded } from "@/lib/audit/dataroomIndexAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { resolveEffectivePerms } from "@/features/sharing/server/permissions/effectivePerms";
import { resolveTreeVisibility } from "@/features/sharing/server/permissions/linkDownloadPerms";
import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { indexFileBodySchema } from "@/lib/api/handlers/datarooms/[id]/index-file/schema";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { safeSheetToCsv } from "@/lib/utils/file/sheets/safeSheetToCsv";

interface DataroomIndexRouteParams extends RouteParams {
  id: string;
}

export interface DataroomIndexArgs {
  organizationId: string;
  organizationName: string;
  userId: string;
  userEmail: string;
  role: MemberRole;
  auditActor: RecordAuditLogOptions["actor"];
  envelopeData: boolean;
  /** Key narrowing: when set, only these links may be indexed. */
  linkIds?: readonly string[] | null | undefined;
}

export async function generateDataroomIndexCore(
  request: NextRequest,
  args: DataroomIndexArgs,
  params: DataroomIndexRouteParams,
) {
  try {
    const translate = await serverMsgTranslator();
    const {
      format,
      linkId,
      columns: rawColumns,
    } = indexFileBodySchema.parse(await readJsonBody(request));

    // The room gate only proves one of the key's links is in the room; the
    // body link must be one the key is actually scoped to.
    if (args.linkIds && !args.linkIds.includes(linkId)) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found for this dataroom",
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

    // Cheap checks first: the full tree load is the expensive part.
    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        key: true,
        isArchived: true,
        isActive: true,
        expiresAt: true,
        audienceType: true,
        groupId: true,
        allowDownload: true,
        domainId: true,
      },
      where: {
        id: linkId,
        dataRoomId: params.id,
        organizationId: args.organizationId,
      },
      with: {
        Domain: {
          columns: {
            slug: true,
            archived: true,
            verified: true,
          },
        },
      },
    });

    if (!link) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found for this dataroom",
      });
    }

    if (link.isArchived) {
      throw new ApiError({
        code: "forbidden",
        message: "Link is archived",
      });
    }

    if (!link.isActive) {
      throw new ApiError({
        code: "forbidden",
        message: "Link is not active",
      });
    }

    if (link.expiresAt && link.expiresAt < new Date()) {
      throw new ApiError({
        code: "forbidden",
        message: "Link has expired",
      });
    }

    if (
      link.domainId &&
      (!link.Domain || link.Domain.archived || !link.Domain.verified)
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "Link is no longer available",
      });
    }

    // Same BusinessPlus gate the viewer path enforces; without it this
    // team-side endpoint generated paid-tier index files on any plan.
    await assertFeatureAllowed(
      args.organizationId,
      "indexFile",
      "Index files require the Business Plus plan. Upgrade to generate them.",
    );

    const dataroom = await downloadTree(params.id, args.organizationId);
    if (!dataroom) {
      throw new ApiError({
        code: "not_found",
        message: "Dataroom not found",
      });
    }

    const toDataroomUrl = () => {
      if (link.Domain?.slug && link.key) {
        return `https://${link.Domain.slug}/${encodeURIComponent(link.key)}`;
      }
      if (link.key) {
        return `/view/${link.key}`;
      }
      return `/view/${link.id}`;
    };

    const toFolderViewerUrl = (folderId: string) => {
      const base = toDataroomUrl();
      const sep = base.includes("?") ? "&" : "?";
      return `${base}${sep}folder=${encodeURIComponent(folderId)}`;
    };

    const toDocumentUrl = (documentId: string) => {
      if (link.Domain?.slug && link.key) {
        return `https://${link.Domain.slug}/${encodeURIComponent(link.key)}/document/${documentId}`;
      }
      const keyOrId = link.key || link.id;
      return `/view/${keyOrId}/document/${documentId}`;
    };

    const toAbsoluteUrl = (path: string) => absoluteOrJoin(origin, path);

    // The index describes what the chosen link's viewers can see: intersect
    // the actor's accessible documents with the link's effective view
    // permissions (same resolution as the viewer preview).
    const accessibleIds = await filterAccessibleDocuments(
      args,
      dataroom.documents.map((doc) => doc.document.id),
    );
    const allNodeIds = [
      ...dataroom.folders.map((folder) => folder.id),
      ...dataroom.documents.map((doc) => doc.id),
    ];
    const permsById = await resolveEffectivePerms(db, {
      dataRoomId: dataroom.id,
      nodeIds: allNodeIds,
      linkId: link.id,
      audienceType: link.audienceType,
      linkGroupId: link.groupId ?? null,
      viewGroupId: null,
      linkAllowDownload: link.allowDownload === true,
      downloadOnlyByNodeId: new Map(
        dataroom.documents
          .filter((doc) => doc.document.downloadOnly)
          .map((doc) => [doc.id, true]),
      ),
    });
    const canViewById = new Map<string, boolean>(
      allNodeIds.map((nodeId) => [
        nodeId,
        permsById.get(nodeId)?.canView ?? false,
      ]),
    );
    const parentById = new Map<string, string | null>([
      ...dataroom.folders.map((f) => [f.id, f.parentId] as const),
      ...dataroom.documents.map((d) => [d.id, d.parentId] as const),
    ]);
    const { hiddenIds, effectiveParentId: effectiveFolderParentId } =
      resolveTreeVisibility(
        allNodeIds.map((nodeId) => ({
          id: nodeId,
          parentId: parentById.get(nodeId) ?? null,
        })),
        canViewById,
      );
    // Re-parent, then recompute paths from the visible tree: the pre-filter
    // paths still contain hidden ancestors' names.
    const visibleFolders = rebaseVisibleFolderPaths(
      dataroom.folders
        .filter((folder) => !hiddenIds.has(folder.id))
        .map((folder) => ({
          ...folder,
          parentId: effectiveFolderParentId(folder.parentId),
        })),
    );
    const visibleDocuments = dataroom.documents
      .filter(
        (doc) => accessibleIds.has(doc.document.id) && !hiddenIds.has(doc.id),
      )
      .map((doc) => ({
        ...doc,
        parentId: effectiveFolderParentId(doc.parentId),
      }));

    const { rows, fileCount, folderCount } = buildIndexRows({
      translate,
      dataroom,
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

    const dataroomSlug = dataroom.name.trim() || "dataroom";
    const generatedAt = new Date().toISOString();
    const linkUrl = toAbsoluteUrl(toDataroomUrl());

    const emitIndexAudit = () => {
      auditIndexDownloaded({
        organizationId: args.organizationId,
        dataRoomId: dataroom.id,
        actor: args.auditActor,
        format: selectedFormat,
        columns: selectedColumns,
        req: request,
      });
    };

    if (selectedFormat === "json") {
      const payload = {
        organization: {
          id: args.organizationId,
          name: args.organizationName,
        },
        generatedBy: {
          id: args.userId,
          email: args.userEmail,
          name: args.userEmail,
        },
        dataroom: {
          id: dataroom.id,
          name: dataroom.name,
        },
        link: {
          id: link.id,
          url: linkUrl,
        },
        generatedAt,
        entries: projectedRows,
        note: {
          missingValues: "",
          sizeUnit: "MB",
          onlineLink: origin ? "absolute" : "relative",
        },
      };

      const json = JSON.stringify(
        args.envelopeData ? { data: payload } : payload,
        null,
        2,
      );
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

    // Data first, metadata elsewhere: a preamble row makes every naive CSV
    // reader treat the title as the header.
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

    const infoSheet = XLSX.utils.aoa_to_sheet([
      ["Dataroom Index", dataroom.name],
      ["Generated at", generatedAt],
      ["Organization", args.organizationName, args.organizationId],
      ["Dataroom", dataroom.name, dataroom.id],
      ["Link URL", linkUrl],
    ]);

    const dataSheetName = getSafeSheetName(dataroom.name, translate);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, dataSheetName);
    // Excel sheet names are unique case-insensitively.
    XLSX.utils.book_append_sheet(
      workbook,
      infoSheet,
      dataSheetName.toLowerCase() === "info" ? "Details" : "Info",
    );

    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const fileName = `${dataroomSlug}-index.xlsx`;
    emitIndexAudit();
    return new NextResponse(new Uint8Array(buffer), {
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

/** JSON index payload is enveloped; CSV/XLSX pass through byte-identical. */
export async function generateDataroomIndexV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return generateDataroomIndexCore(
    request,
    {
      organizationId: context.organizationId,
      organizationName: context.organization.name,
      userId: actor.userId,
      userEmail: context.userEmail,
      role: actor.role,
      auditActor: apiActor(context),
      envelopeData: true,
      linkIds: actor.linkIds,
    },
    { ...params, id: routeParam(params, "id") },
  );
}
