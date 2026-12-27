import "server-only";

import { count, db, eq } from "@hvelv/db";
import { page } from "@hvelv/db/schema";

import { buildViewAgreementPageUrl } from "@/features/viewer/shared/view/links/loads/buildViewAssetUrl.ts";
import type { AgreementPages } from "@/lib/api/documentPagesQuery";

export async function listAgreementPages(input: {
  linkId: string;
  documentId: string;
  documentVersionId: string;
  hasPages: boolean;
  pageCount: number | null;
  offset: number;
  limit: number;
  includePageMetadata: boolean;
  baseUrl: string;
}): Promise<AgreementPages> {
  const {
    linkId,
    documentId,
    documentVersionId,
    hasPages,
    offset,
    limit,
    includePageMetadata,
    baseUrl,
  } = input;

  if (!hasPages) {
    // Never echo the declared pageCount default (1): consumers treat a
    // positive count as real pages and render fake loading placeholders.
    return {
      documentId,
      documentVersionId,
      hasPages: false,
      pageCount: 0,
      pages: [],
      offset,
      limit,
      hasMore: false,
    };
  }

  const columns = includePageMetadata
    ? ({ pageNumber: true, metadata: true } as const)
    : ({ pageNumber: true } as const);

  const [pages, totals] = await Promise.all([
    db.query.page.findMany({
      columns,
      where: { documentVersionId },
      orderBy: { pageNumber: "asc" },
      offset,
      limit,
    }),
    db
      .select({ total: count() })
      .from(page)
      .where(eq(page.documentVersionId, documentVersionId)),
  ]);
  const total = totals[0]?.total ?? 0;

  return {
    documentId,
    documentVersionId,
    hasPages: true,
    pageCount: total,
    pages: pages.map((row) => ({
      pageNumber: row.pageNumber,
      url: buildViewAgreementPageUrl({
        baseUrl,
        linkId,
        pageNumber: row.pageNumber,
      }),
      metadata: "metadata" in row ? row.metadata : null,
    })),
    offset,
    limit,
    hasMore: offset + pages.length < total,
  };
}
