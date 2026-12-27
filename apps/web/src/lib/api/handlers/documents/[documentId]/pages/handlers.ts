import { db, eq, type MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { page } from "@hvelv/db/schema";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { DocumentAccessRecord } from "@/lib/api/context";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import {
  docPagesFieldsFromParams,
  includePageMeta,
  offsetLimitFromParams,
  pageMetaFromParams,
  PAGES_DEFAULT_LIMIT,
  shapePagesResponse,
  type DocPages,
} from "@/lib/api/documentPagesQuery";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { getFileCategoryFromMime } from "@/lib/constants/fileTypes";
import { orgS3Options } from "@/lib/storage/s3Client";
import {
  BROWSER_PRESIGN_TTL_SEC,
  getSignedDownloadUrl,
} from "@/lib/storage/signedUrl";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import { isScriptableContent } from "@/lib/utils/file/scriptableContent";

function jsonForDocumentPages(
  mode: ReturnType<typeof docPagesFieldsFromParams>,
  body: DocPages,
) {
  return shapePagesResponse(mode, body);
}

export interface DocumentPagesArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
  organization: { id: OrganizationId; metadata: string | null };
  document: DocumentAccessRecord;
}

async function getDocumentPagesCore(
  request: NextRequest,
  context: DocumentPagesArgs,
) {
  const s3Options = orgS3Options(context, context.organizationId);

  const searchParams = request.nextUrl.searchParams;
  const { offset, limit } = offsetLimitFromParams(
    searchParams,
    PAGES_DEFAULT_LIMIT,
  );
  const fieldsMode = docPagesFieldsFromParams(searchParams);
  const includePageMetadata = includePageMeta(
    fieldsMode,
    pageMetaFromParams(searchParams),
    "org",
  );
  const versionNumberRaw = searchParams.get("versionNumber")?.trim() ?? "";
  let versionNumber: number | null = null;
  if (versionNumberRaw !== "") {
    const n = Number(versionNumberRaw);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid version number",
      });
    }
    versionNumber = n;
  }

  const documentId = context.document.id;

  const version = await db.query.DocumentVersion.findFirst({
    columns: {
      id: true,
      processingStatus: true,
      processingError: true,
      hasPages: true,
      pageCount: true,
      type: true,
      contentType: true,
      originalFilePath: true,
      storageType: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
    },
    where: {
      documentId,
      ...(versionNumber !== null ? { versionNumber } : { isPrimary: true }),
    },
  });

  if (versionNumberRaw !== "" && !version) {
    throw new ApiError({
      code: "not_found",
      message: `Version ${versionNumberRaw} not found for this document`,
    });
  }

  if (!version) {
    return jsonForDocumentPages(fieldsMode, {
      documentId,
      documentVersionId: null,
      processingStatus: null,
      processingError: null,
      hasPages: false,
      pageCount: null,
      pages: [],
      offset,
      limit,
      hasMore: false,
    });
  }

  const stampedTarget = targetForVersionRow(version);

  if (!version.hasPages) {
    const isImageDocument =
      version.type === "image" ||
      (version.contentType &&
        (version.contentType.startsWith("image/") ||
          getFileCategoryFromMime(version.contentType) === "image"));

    if (
      isImageDocument &&
      version.originalFilePath &&
      version.storageType === "S3_PATH" &&
      offset === 0
    ) {
      // SVG/HTML/XML page "images" are scriptable: download, don't execute on our origin.
      const scriptable = isScriptableContent({
        mime: version.contentType,
        fileName: version.originalFilePath,
      });
      const imageUrl = await getSignedDownloadUrl(
        version.originalFilePath,
        context.organizationId,
        BROWSER_PRESIGN_TTL_SEC,
        {
          ...s3Options,
          ...(stampedTarget ? { target: stampedTarget } : {}),
          ...(scriptable
            ? {
                asAttachment: {
                  filename: version.originalFilePath.split("/").pop() ?? "file",
                },
              }
            : {}),
        },
      );

      return jsonForDocumentPages(fieldsMode, {
        documentId,
        documentVersionId: version.id,
        processingStatus: version.processingStatus,
        processingError: version.processingError,
        hasPages: true,
        pageCount: 1,
        pages: imageUrl
          ? [
              {
                pageNumber: 1,
                url: imageUrl,
                metadata: null,
              },
            ]
          : [],
        offset,
        limit,
        hasMore: false,
      });
    }

    if (isImageDocument && offset > 0) {
      return jsonForDocumentPages(fieldsMode, {
        documentId,
        documentVersionId: version.id,
        processingStatus: version.processingStatus,
        processingError: version.processingError,
        hasPages: true,
        pageCount: 1,
        pages: [],
        offset,
        limit,
        hasMore: false,
      });
    }

    return jsonForDocumentPages(fieldsMode, {
      documentId,
      documentVersionId: version.id,
      processingStatus: version.processingStatus,
      processingError: version.processingError,
      hasPages: false,
      pageCount: version.pageCount,
      pages: [],
      offset,
      limit,
      hasMore: false,
    });
  }

  const pageColumns = includePageMetadata
    ? ({
        pageNumber: true,
        originalPath: true,
        metadata: true,
      } as const)
    : ({
        pageNumber: true,
        originalPath: true,
      } as const);

  const [pages, total] = await Promise.all([
    db.query.page.findMany({
      columns: pageColumns,
      where: { documentVersionId: version.id },
      orderBy: { pageNumber: "asc" },
      offset,
      limit,
    }),
    db.$count(page, eq(page.documentVersionId, version.id)),
  ]);

  const pagesWithUrls = await Promise.all(
    pages.map(async (p) => {
      const url = p.originalPath
        ? await getSignedDownloadUrl(
            p.originalPath,
            context.organizationId,
            BROWSER_PRESIGN_TTL_SEC,
            {
              ...s3Options,
              ...(stampedTarget ? { target: stampedTarget } : {}),
            },
          )
        : null;
      return {
        pageNumber: p.pageNumber,
        url,
        metadata: "metadata" in p ? p.metadata : null,
      };
    }),
  );

  return jsonForDocumentPages(fieldsMode, {
    documentId,
    documentVersionId: version.id,
    processingStatus: version.processingStatus,
    processingError: version.processingError,
    hasPages: true,
    pageCount: version.pageCount ?? total,
    pages: pagesWithUrls,
    offset,
    limit,
    hasMore: offset + pagesWithUrls.length < total,
  });
}

export async function getDocumentPagesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const args = {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  };
  return NextResponse.json({
    data: await getDocumentPagesCore(request, {
      ...args,
      organization: {
        id: context.organization.id,
        metadata: context.organization.metadata,
      },
      document: await resolveDocumentForAccess(args, routeParam(params, "id")),
    }),
  });
}
