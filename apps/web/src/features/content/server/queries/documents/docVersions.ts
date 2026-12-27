import "server-only";

import { db, sql } from "@hvelv/db";
import { DocumentVersion } from "@hvelv/db/schema";
import {
  boundedPage,
  boundedPageCount,
  MAX_PER_PAGE,
} from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

const DEFAULT_PER_PAGE = 10;

export interface DocVersion {
  id: string;
  versionNumber: number;
  versionName: string | null;
  type: string | null;
  contentType: string | null;
  originalFileName: string | null;
  fileSize: number | null;
  pageCount: number | null;
  length: number | null;
  sheetsName: string[];
  isPrimary: boolean;
  processingStatus: string;
  processingError: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
}

export interface DocVersionsOptions {
  documentId: string;
  organizationId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
}

function docVersionsOrderBy(sort: string | undefined) {
  const first = tryParseColumnSortParam(sort)?.[0];
  const dir: "asc" | "desc" = first?.desc === false ? "asc" : "desc";
  switch (first?.id) {
    case undefined:
      return { versionNumber: "desc" as const };
    case "originalFileName":
      return { originalFileName: dir, versionNumber: "desc" as const };
    case "fileSize":
      return { fileSize: dir, versionNumber: "desc" as const };
    case "pageCount":
      return { pageCount: dir, versionNumber: "desc" as const };
    case "createdAt":
      return { createdAt: dir, versionNumber: "desc" as const };
    case "isPrimary":
      return { isPrimary: dir, versionNumber: "desc" as const };
    case "createdBy":
      return { User: { name: dir }, versionNumber: "desc" as const };
    default:
      return { versionNumber: "desc" as const };
  }
}

export interface DocVersions {
  versions: DocVersion[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
}

export async function getDocVersions(
  params: DocVersionsOptions,
): Promise<DocVersions> {
  const { documentId } = params;
  const perPage = clampListPerPage(params.perPage, {
    defaultPerPage: DEFAULT_PER_PAGE,
    maxPerPage: MAX_PER_PAGE,
  });
  const window = boundedPage(params.page ?? 1, perPage);
  const page = window.page;

  // Defense in depth: versions have no org column, so prove the document belongs
  // to this org - a direct reuse must not leak cross-org versions by ID guess.
  const owner = await db.query.document.findFirst({
    columns: { id: true },
    where: { id: documentId, organizationId: params.organizationId },
  });
  if (!owner) {
    return { versions: [], total: 0, page, perPage, pageCount: 1 };
  }

  const [versionsResult, total] = await Promise.all([
    db.query.DocumentVersion.findMany({
      columns: {
        id: true,
        versionNumber: true,
        versionName: true,
        type: true,
        contentType: true,
        originalFileName: true,
        fileSize: true,
        pageCount: true,
        length: true,
        sheetsName: true,
        isPrimary: true,
        processingStatus: true,
        processingError: true,
        createdAt: true,
        updatedAt: true,
      },
      where: { documentId },
      with: {
        User: {
          columns: {
            id: true,
            name: true,
            email: true,
            image: true,
          },
        },
      },
      orderBy: docVersionsOrderBy(params.sort),
      offset: window.offset,
      limit: perPage,
    }),
    db.$count(
      sql`(SELECT 1 FROM ${DocumentVersion} WHERE ${DocumentVersion.documentId} = ${documentId})`,
    ),
  ]);

  const versions: DocVersion[] = versionsResult.map((version) => ({
    id: version.id,
    versionNumber: version.versionNumber,
    versionName: version.versionName,
    type: version.type,
    contentType: version.contentType,
    originalFileName: version.originalFileName,
    fileSize: version.fileSize,
    pageCount: version.pageCount,
    length: version.length,
    sheetsName: version.sheetsName ?? [],
    isPrimary: version.isPrimary,
    processingStatus: version.processingStatus,
    processingError: version.processingError,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
    createdBy: version.User
      ? {
          id: version.User.id,
          name: version.User.name,
          email: version.User.email,
          image: version.User.image,
        }
      : {
          id: "",
          name: null,
          email: "",
          image: null,
        },
  }));

  const pageCount = boundedPageCount(
    total === 0 ? 1 : Math.ceil(total / perPage),
    perPage,
  );
  return { versions, total, page, perPage, pageCount };
}
