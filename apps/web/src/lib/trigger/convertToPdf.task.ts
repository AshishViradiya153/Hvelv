import { logger, task } from "@trigger.dev/sdk/v3";

import { and, db, eq } from "@hvelv/db";
import { DocumentVersion } from "@hvelv/db/schema";

import { docPageLimitMsg } from "@/lib/constants/content";
import { PdfTooLargeError } from "@/lib/mupdf/runtime";

import { updateStatus } from "./utils/status";

const TASK_MAX_DURATION_SEC = 30 * 60;

export const convertToPdf = task({
  id: "convert-docs-to-pdf",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: {
    maxAttempts: 3,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
    factor: 2,
    randomize: true,
  },
  run: async (payload: { documentVersionId: string }) => {
    const { documentVersionId } = payload;

    const { convertDocsToPdf } =
      await import("@/features/documents/server/processing/convertDocsToPdf");

    logger.info(
      `[convert-docs-to-pdf] Starting conversion for document version: ${documentVersionId}`,
    );

    const documentVersion = await db.query.DocumentVersion.findFirst({
      columns: {
        id: true,
        type: true,
        processingStatus: true,
      },
      where: { id: documentVersionId },
    });

    if (!documentVersion) {
      console.error(
        `[convert-docs-to-pdf] Document version not found: ${documentVersionId}`,
      );
      throw new Error(`Document version not found: ${documentVersionId}`);
    }

    if (documentVersion.type !== "docs" && documentVersion.type !== "slides") {
      logger.info(
        `[convert-docs-to-pdf] Skipping non-docs/slides document: ${documentVersionId} (type: ${documentVersion.type})`,
      );
      return {
        success: true,
        message: "Skipped: Not a docs/slides document",
      };
    }

    if (documentVersion.processingStatus === "COMPLETED") {
      logger.info(
        `[convert-docs-to-pdf] Already processed for document version: ${documentVersionId}`,
      );
      return {
        success: true,
        message: "Document already converted to PDF",
      };
    }

    // Atomic claim: only one concurrent run proceeds; losers exit.
    const { claimVersionForProcessing, markVersionFailed } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    const claimedAttempt = await claimVersionForProcessing(documentVersionId);
    if (claimedAttempt == null) {
      logger.info(
        `[convert-docs-to-pdf] Skipping duplicate run: ${documentVersionId}`,
      );
      return { success: true, message: "Skipped: duplicate run" };
    }

    logger.info(
      `[convert-docs-to-pdf] Converting ${documentVersion.type} to PDF...`,
    );
    updateStatus({ progress: 15, text: "Converting to PDF..." });

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await convertDocsToPdf(documentVersionId);
    } catch (conversionError) {
      const errorMessage =
        conversionError instanceof Error
          ? conversionError.message
          : String(conversionError);
      console.error(
        `[convert-docs-to-pdf] PDF conversion failed:`,
        errorMessage,
      );

      const terminal = conversionError instanceof PdfTooLargeError;
      await markVersionFailed(
        documentVersionId,
        errorMessage,
        claimedAttempt,
        terminal ? { terminal: true } : undefined,
      );

      updateStatus({ progress: 15, text: `Failed: ${errorMessage}` });
      if (terminal) {
        return { success: false, message: errorMessage };
      }
      throw new Error(`PDF conversion failed: ${errorMessage}`, {
        cause: conversionError,
      });
    }

    logger.info(
      `[convert-docs-to-pdf] Successfully converted to PDF (${pdfBuffer.length} bytes)`,
    );

    try {
      const { isVersionClaimHeld } =
        await import("@/features/documents/server/versions/queueVersionProcessing");
      if (!(await isVersionClaimHeld(documentVersionId, claimedAttempt))) {
        return { success: true, message: "Skipped: claim superseded" };
      }
      const { getPageUploadContext, uploadConvertedPdf } =
        await import("@/features/documents/server/processing/uploadPageImage");
      const uploadCtx = await getPageUploadContext(documentVersionId);
      const convertedPdfPath = await uploadConvertedPdf(uploadCtx, pdfBuffer);
      try {
        // Claim-fenced write: a superseded zombie run must neither point
        // the row at its blob nor delete the winner's (same deterministic
        // key) on failure.
        const updated = await db
          .update(DocumentVersion)
          .set({ convertedPdfPath })
          .where(
            and(
              eq(DocumentVersion.id, documentVersionId),
              eq(DocumentVersion.processingAttempts, claimedAttempt),
              eq(DocumentVersion.processingStatus, "PROCESSING"),
            ),
          )
          .returning({ id: DocumentVersion.id });
        if (updated.length === 0) {
          return { success: true, message: "Skipped: claim superseded" };
        }
      } catch (dbError) {
        const current = await db.query.DocumentVersion.findFirst({
          columns: { processingAttempts: true },
          where: { id: documentVersionId },
        });
        if (current?.processingAttempts === claimedAttempt) {
          // The blob is uploaded but has no row to reclaim it; remove it so
          // a retry doesn't leave an orphaned converted PDF.
          const { deleteOrphanUpload } =
            await import("@/lib/storage/deleteOrphanUpload");
          await deleteOrphanUpload({
            organizationId: uploadCtx.organizationId,
            key: convertedPdfPath,
            label: "converted pdf row write failed",
            target: uploadCtx.target,
          }).catch(() => undefined);
        }
        throw dbError;
      }
    } catch (storeError) {
      const errorMessage =
        storeError instanceof Error ? storeError.message : String(storeError);
      console.error(
        `[convert-docs-to-pdf] Converted PDF store failed:`,
        errorMessage,
      );

      await markVersionFailed(documentVersionId, errorMessage, claimedAttempt);

      throw new Error(`Converted PDF store failed: ${errorMessage}`, {
        cause: storeError,
      });
    }

    const { processPdfToPages } =
      await import("@/features/documents/server/processing/processPdfToPages");
    const { PageLimitError } =
      await import("@/features/documents/server/processing/pdfToImages");
    updateStatus({ progress: 20, text: "Processing PDF pages..." });

    let pageCount: number;
    try {
      pageCount = await processPdfToPages(pdfBuffer, documentVersionId, {
        logPrefix: "[convert-docs-to-pdf]",
        claimedAttempt,
        onProgress: (progress, text) => {
          const scaledProgress = 20 + Math.round((progress / 100) * 80);
          updateStatus({ progress: scaledProgress, text });
        },
      });
    } catch (error) {
      // Already FAILED. Returning rather than throwing is what stops Trigger
      // retrying a conversion that can never fit the page limit.
      if (error instanceof PageLimitError) {
        return { success: false, message: docPageLimitMsg() };
      }
      if (error instanceof PdfTooLargeError) {
        return { success: false, message: error.message };
      }
      throw error;
    }

    return {
      success: true,
      message: "Document converted to images successfully",
      pageCount,
    };
  },
});
