import "server-only";

import { and, db, eq } from "@hvelv/db";
import { document, DocumentVersion, page } from "@hvelv/db/schema";

import {
  PDF_SEARCH_INDEX_MAX_CHARS,
  PDF_SEARCH_INDEX_VERSION,
  type PdfSearchIndex,
  type PdfSearchLine,
} from "@/features/documents/server/processing/pdfSearchModel";
import {
  convertPdfToImages,
  PageLimitError,
} from "@/features/documents/server/processing/pdfToImages";
import {
  deletePdfSearchIndex,
  getPageUploadContext,
  uploadPageImage,
  uploadPdfSearchIndex,
} from "@/features/documents/server/processing/uploadPageImage";
import { invalidatePdfSearchIndex } from "@/features/documents/server/search/loadPdfSearchIndex";
import { docPageLimitMsg, MAX_PAGES_LIMIT } from "@/lib/constants/content";
import { defined } from "@/lib/defined";
import { PdfTooLargeError } from "@/lib/mupdf/runtime";

export interface PdfToPagesOptions {
  logPrefix?: string | undefined;
  claimedAttempt: number;
  onProgress: (progress: number, text: string) => void;
  signal?: AbortSignal | undefined;
}

type PageRecord = {
  pageNumber: number;
  imagePath: string;
  pageLinks: Array<{ href: string; coords: string }> | undefined;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  scaleFactor: number;
  searchLines: PdfSearchLine[] | undefined;
};

export async function processPdfToPages(
  pdfBuffer: Buffer,
  documentVersionId: string,
  options: PdfToPagesOptions,
): Promise<number> {
  const { logPrefix = "[process-pdf-to-pages]", claimedAttempt } = options;

  const safeProgress = (progress: number, text: string) => {
    try {
      options.onProgress(progress, text);
    } catch {
      // a failing progress callback must not fail the job
    }
  };

  const docVersionCheck = await db.query.DocumentVersion.findFirst({
    columns: {
      documentId: true,
      isPrimary: true,
      processingStatus: true,
      processingAttempts: true,
    },
    where: { id: documentVersionId },
    with: {
      document: {
        columns: { organizationId: true },
      },
    },
  });

  // A superseded or already-completed run would only redo the owner's work:
  // stop before rendering. The commit re-checks for runs superseded mid-render.
  if (
    docVersionCheck?.processingStatus !== "PROCESSING" ||
    docVersionCheck.processingAttempts !== claimedAttempt
  ) {
    console.warn(`${logPrefix} Claim not held; skipping render`);
    return 0;
  }

  // Cleanup deletes are claim-fenced: a timed-out zombie run must never
  // delete page images a retry attempt has since committed (keys are
  // deterministic per version+page).
  const claimStillHeld = async (): Promise<boolean> => {
    const current = await db.query.DocumentVersion.findFirst({
      columns: { processingStatus: true, processingAttempts: true },
      where: { id: documentVersionId },
    });
    return (
      current?.processingStatus === "PROCESSING" &&
      current.processingAttempts === claimedAttempt
    );
  };
  const deleteIfClaimHeld = async (
    images: Array<{ imagePath: string }>,
    organizationId: string,
    target?: import("@hvelv/object-storage").StorageTarget | undefined,
  ): Promise<void> => {
    if (images.length === 0) return;
    if (!(await claimStillHeld())) return;
    await deleteUploadedPageImages(images, organizationId, target);
  };
  // The search index key is deterministic per version: an unfenced delete
  // from a superseded zombie run would remove the winning attempt's index.
  const deleteSearchIndexIfClaimHeld = async (
    ctx: Awaited<ReturnType<typeof getPageUploadContext>>,
  ): Promise<void> => {
    if (!(await claimStillHeld())) return;
    await deletePdfSearchIndex(ctx);
  };

  // Used inside the try so a setup failure also marks the version FAILED.
  const pageRecords: Array<PageRecord | undefined> = [];
  let orderedRecords: PageRecord[];

  let pageCount: number;
  let uploadCtx: Awaited<ReturnType<typeof getPageUploadContext>> | undefined;
  // Captured alongside uploadCtx: catch blocks below read it even when
  // getPageUploadContext itself threw (uploadCtx still undefined there).
  let uploadTarget:
    Awaited<ReturnType<typeof getPageUploadContext>>["target"] | undefined;
  let searchIndex: PdfSearchIndex | undefined;
  const searchTextBudget = { remainingChars: PDF_SEARCH_INDEX_MAX_CHARS };
  safeProgress(10, "Converting PDF to images...");
  const { markVersionFailed } =
    await import("@/features/documents/server/versions/queueVersionProcessing");
  try {
    uploadCtx = await getPageUploadContext(documentVersionId, "webp");
    uploadTarget = uploadCtx.target;

    await convertPdfToImages(pdfBuffer, {
      scale: 4.0,
      format: "webp",
      quality: 100,
      signal: options.signal,
      // All ingestion paths land here, so `numPages` is untrusted input.
      maxPages: MAX_PAGES_LIMIT,
      // Render ahead by one upload to bound memory to a couple of page buffers.
      onPageConcurrency: 2,
      // Extract text from the already-loaded page (no second PDF parse).
      extractSearchText: true,
      searchTextBudget,
      onPage: async (pageImage, totalPages) => {
        // Fence uploads like deletes/commit: a superseded zombie must not
        // overwrite the winning attempt's page images at this rendition.
        if (!(await claimStillHeld())) {
          throw new Error("Processing superseded by a newer attempt");
        }
        const uploaded = await uploadPageImage(defined(uploadCtx), pageImage);
        pageRecords[pageImage.pageNumber - 1] = {
          pageNumber: pageImage.pageNumber,
          imagePath: uploaded.imagePath,
          pageLinks: pageImage.pageLinks,
          originalWidth: pageImage.originalWidth,
          originalHeight: pageImage.originalHeight,
          width: pageImage.width,
          height: pageImage.height,
          scaleFactor: pageImage.scaleFactor,
          searchLines: pageImage.searchLines,
        };

        const percent =
          10 +
          Math.round((pageImage.pageNumber / Math.max(1, totalPages)) * 80);
        safeProgress(
          percent,
          `Processing pages... (${pageImage.pageNumber}/${totalPages})`,
        );
      },
    });

    orderedRecords = pageRecords.filter(
      (record): record is PageRecord => record !== undefined,
    );
    pageCount = orderedRecords.length;

    const indexedPageCount = orderedRecords.filter(
      (record) => (record.searchLines?.length ?? 0) > 0,
    ).length;
    if (searchTextBudget.remainingChars <= 0) {
      console.warn(
        `${logPrefix} Search text budget exhausted: only ${indexedPageCount}/${pageCount} pages indexed`,
      );
    } else if (indexedPageCount < pageCount) {
      console.warn(
        `${logPrefix} ${pageCount - indexedPageCount} page(s) have no searchable text (scanned or image-only)`,
      );
    }

    safeProgress(92, "Preparing search index...");
    searchIndex = {
      version: PDF_SEARCH_INDEX_VERSION,
      pageCount,
      pages: orderedRecords.map((record) => ({
        pageNumber: record.pageNumber,
        width: record.originalWidth,
        height: record.originalHeight,
        lines: record.searchLines ?? [],
      })),
    };
  } catch (conversionError) {
    await deleteIfClaimHeld(
      pageRecords.flatMap((record) =>
        record ? [{ imagePath: record.imagePath }] : [],
      ),
      docVersionCheck.document.organizationId,
      uploadCtx?.target,
    );
    // Declined, not broken: a retry would fail the same way.
    if (conversionError instanceof PageLimitError) {
      await markVersionFailed(
        documentVersionId,
        docPageLimitMsg(),
        claimedAttempt,
        {
          terminal: true,
        },
      );
      safeProgress(10, docPageLimitMsg());
      throw conversionError;
    }
    if (conversionError instanceof PdfTooLargeError) {
      const msg = `Too large to process previews (limit ${Math.floor(conversionError.maxBytes / (1024 * 1024))} MiB). The original file remains available to download.`;
      await markVersionFailed(documentVersionId, msg, claimedAttempt, {
        terminal: true,
      });
      safeProgress(10, msg);
      throw conversionError;
    }

    const errorMessage =
      conversionError instanceof Error
        ? conversionError.message
        : String(conversionError);
    console.error(
      `${logPrefix} PDF to images conversion failed:`,
      errorMessage,
    );

    await markVersionFailed(
      documentVersionId,
      `Failed to convert PDF to images: ${errorMessage}`,
      claimedAttempt,
    );

    safeProgress(10, `Failed: ${errorMessage}`);
    throw new Error(`Failed to convert PDF to images: ${errorMessage}`, {
      cause: conversionError,
    });
  }

  if (pageCount === 0) {
    await deleteIfClaimHeld(
      pageRecords.flatMap((record) =>
        record ? [{ imagePath: record.imagePath }] : [],
      ),
      docVersionCheck.document.organizationId,
      uploadTarget,
    );
    const errorMessage = "No pages found in PDF";
    console.error(`${logPrefix} ${errorMessage}`);

    await markVersionFailed(documentVersionId, errorMessage, claimedAttempt);

    safeProgress(10, `Failed: ${errorMessage}`);
    throw new Error(errorMessage);
  }

  console.warn(`${logPrefix} Converted ${pageCount} pages to images`);

  safeProgress(95, "Finalizing...");
  const pageRecord = orderedRecords.map((rec) => ({
    documentVersionId,
    pageNumber: rec.pageNumber,
    originalPath: rec.imagePath,
    pageLinks: rec.pageLinks,
    metadata: {
      originalWidth: rec.originalWidth,
      originalHeight: rec.originalHeight,
      width: rec.width,
      height: rec.height,
      scaleFactor: rec.scaleFactor,
    },
  }));

  let searchIndexUploaded = false;
  const hasSearchIndexUploaded = (): boolean => searchIndexUploaded;
  {
    try {
      // A superseded zombie must not overwrite the winner's search index.
      const { isVersionClaimHeld } =
        await import("@/features/documents/server/versions/queueVersionProcessing");
      if (await isVersionClaimHeld(documentVersionId, claimedAttempt)) {
        await uploadPdfSearchIndex(uploadCtx, searchIndex);
        searchIndexUploaded = true;
      }
    } catch (indexError) {
      const message =
        indexError instanceof Error ? indexError.message : String(indexError);
      await deleteIfClaimHeld(
        orderedRecords.map((record) => ({ imagePath: record.imagePath })),
        docVersionCheck.document.organizationId,
        uploadTarget,
      );
      console.error(`${logPrefix} PDF search indexing failed:`, message);
      await deleteSearchIndexIfClaimHeld(uploadCtx).catch(
        (deleteError: unknown) => {
          console.error(
            `${logPrefix} Failed to remove stale search index:`,
            deleteError,
          );
        },
      );
      await markVersionFailed(
        documentVersionId,
        `Failed to index PDF for search: ${message}`,
        claimedAttempt,
      );
      throw new Error(`PDF search indexing failed: ${message}`, {
        cause: indexError,
      });
    }
  }

  const committed = await db
    .transaction(async (tx) => {
      // Lock order is document -> version everywhere (restore, rename): take
      // the document row first so a concurrent primary swap cannot deadlock.
      const [lockedDoc] = await tx
        .select({ id: document.id })
        .from(document)
        .where(eq(document.id, docVersionCheck.documentId))
        .for("update");
      if (!lockedDoc) return null;
      const [owned] = await tx
        .select({
          id: DocumentVersion.id,
          isPrimary: DocumentVersion.isPrimary,
        })
        .from(DocumentVersion)
        .where(
          and(
            eq(DocumentVersion.id, documentVersionId),
            eq(DocumentVersion.processingStatus, "PROCESSING"),
            eq(DocumentVersion.processingAttempts, claimedAttempt),
          ),
        )
        .for("update");
      if (!owned) return null;
      // Replaced only here, by the claim owner: a superseded run must never
      // touch committed pages (their image keys are the same deterministic ones).
      const previous = await tx
        .delete(page)
        .where(eq(page.documentVersionId, documentVersionId))
        .returning({ originalPath: page.originalPath });
      await tx.insert(page).values(pageRecord);
      await tx
        .update(DocumentVersion)
        .set({
          pageCount,
          hasPages: true,
          processingStatus: "COMPLETED",
          processingError: null,
          updatedAt: new Date(),
        })
        .where(eq(DocumentVersion.id, documentVersionId));
      // Only the primary version sets the row's pageCount; isPrimary was read
      // under the version lock, so a concurrent v2 upload cannot slip between.
      if (owned.isPrimary) {
        await tx
          .update(document)
          .set({ pageCount, updatedAt: new Date() })
          .where(eq(document.id, docVersionCheck.documentId));
      }
      return previous;
    })
    .catch(async (error: unknown) => {
      await deleteIfClaimHeld(
        orderedRecords.map((record) => ({ imagePath: record.imagePath })),
        docVersionCheck.document.organizationId,
        uploadTarget,
      );
      if (hasSearchIndexUploaded()) {
        await deleteSearchIndexIfClaimHeld(uploadCtx).catch(
          (deleteError: unknown) => {
            console.error(
              `${logPrefix} Failed to remove uncommitted search index:`,
              deleteError,
            );
          },
        );
      }
      throw error;
    });

  if (!committed) {
    console.warn(`${logPrefix} Claim superseded; pages not written`);
    return 0;
  }

  invalidatePdfSearchIndex({
    organizationId: docVersionCheck.document.organizationId,
    documentId: docVersionCheck.documentId,
  });

  await deleteUnusedPageImages(
    committed,
    pageRecord,
    docVersionCheck.document.organizationId,
    uploadTarget,
  );

  safeProgress(100, "Processing complete");

  console.warn(
    `${logPrefix} Successfully created ${orderedRecords.length} page records`,
  );

  return orderedRecords.length;
}

/** Best-effort cleanup of page images uploaded before a failure (keys are version-scoped). */
async function deleteUploadedPageImages(
  records: Array<{ imagePath: string }>,
  organizationId: string | undefined,
  target?: import("@hvelv/object-storage").StorageTarget | undefined,
): Promise<void> {
  await deleteUnusedPageImages(
    records.map((record) => ({ originalPath: record.imagePath })),
    [],
    organizationId,
    target,
  );
}

/** Best-effort: images of the replaced rows that the new pages no longer use. */
async function deleteUnusedPageImages(
  previous: Array<{ originalPath: string | null }>,
  current: Array<{ originalPath: string | null }>,
  organizationId: string | undefined,
  target?: import("@hvelv/object-storage").StorageTarget | undefined,
): Promise<void> {
  if (!organizationId) return;
  const kept = new Set(current.map((p) => p.originalPath));
  const unused = previous
    .map((p) => p.originalPath)
    .filter((p): p is string => Boolean(p) && !kept.has(p));
  if (unused.length === 0) return;
  const { deleteOrphanUpload } =
    await import("@/lib/storage/deleteOrphanUpload");
  await Promise.allSettled(
    unused.map((key) =>
      deleteOrphanUpload({
        organizationId,
        key,
        label: "stale derived asset",
        ...(target ? { target } : {}),
      }),
    ),
  );
}
