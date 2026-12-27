import { logger, task } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";

import { PageLimitError } from "@/features/documents/server/processing/pdfToImages";
import { docPageLimitMsg } from "@/lib/constants/content";
import { defined } from "@/lib/defined";
import { PdfTooLargeError } from "@/lib/mupdf/runtime";
import { ObjectTooLargeError } from "@/lib/storage/download";

import { updateStatus } from "./utils/status";

function safeUpdateStatus(status: { progress: number; text: string }) {
  try {
    updateStatus(status);
  } catch {
    // ignore - never let progress callback block or fail the run
  }
}
const TASK_MAX_DURATION_SEC = 30 * 60;
const CONVERSION_TIMEOUT_MS = 25 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
export const processPdfPages = task({
  id: "process-pdf-pages",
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
    const [{ downloadPdfFromS3 }, { processPdfToPages }] = await Promise.all([
      import("@/features/documents/server/delivery/downloadPdfFromS3"),
      import("@/features/documents/server/processing/processPdfToPages"),
    ]);
    const stepLog = (step: string) =>
      logger.info(
        `[process-pdf-pages] ${new Date().toISOString()} ${step} documentVersionId=${documentVersionId}`,
      );
    stepLog("Starting processing");
    const documentVersion = await db.query.DocumentVersion.findFirst({
      columns: {
        id: true,
        type: true,
        contentType: true,
        processingStatus: true,
        hasPages: true,
        pageCount: true,
      },
      where: { id: documentVersionId },
    });
    if (!documentVersion) {
      console.error(
        `[process-pdf-pages] Document version not found: ${documentVersionId}`,
      );
      throw new Error(`Document version not found: ${documentVersionId}`);
    }
    if (
      documentVersion.type !== "pdf" &&
      documentVersion.contentType !== "application/pdf"
    ) {
      logger.info(
        `[process-pdf-pages] Skipping non-PDF document: ${documentVersionId}`,
      );
      return {
        success: true,
        message: "Skipped: Not a PDF document",
      };
    }
    if (
      documentVersion.processingStatus === "COMPLETED" &&
      documentVersion.hasPages
    ) {
      const pageCount = documentVersion.pageCount ?? 0;
      logger.info(
        `[process-pdf-pages] Already processed for document version: ${documentVersionId}`,
      );
      return {
        success: true,
        message: "Pages already processed",
        pageCount,
      };
    }
    const { claimVersionForProcessing, markVersionFailed } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    const claimedAttempt = await claimVersionForProcessing(documentVersionId);
    if (claimedAttempt == null) {
      const current = await db.query.DocumentVersion.findFirst({
        columns: { processingStatus: true, hasPages: true, pageCount: true },
        where: { id: documentVersionId },
      });
      if (current?.processingStatus === "COMPLETED" && current.hasPages) {
        return {
          success: true,
          message: "Pages already processed",
          pageCount: current.pageCount ?? 0,
        };
      }
      logger.info(
        `[process-pdf-pages] Skipping duplicate run for document version: ${documentVersionId}`,
      );
      return { success: true, message: "Skipped: duplicate run" };
    }
    safeUpdateStatus({ progress: 5, text: "Downloading PDF..." });
    logger.info(
      `[process-pdf-pages] Downloading PDF from S3 (timeout ${DOWNLOAD_TIMEOUT_MS / 1000}s)...`,
    );
    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await downloadPdfFromS3(documentVersionId, {
        timeoutMs: DOWNLOAD_TIMEOUT_MS,
      });
    } catch (downloadError) {
      const msg =
        downloadError instanceof Error
          ? downloadError.message
          : String(downloadError);
      stepLog(`Download failed: ${msg}`);
      // Oversized objects can never fit the processing cap: fail terminally
      // instead of burning Trigger retries and manual retry attempts.
      if (downloadError instanceof ObjectTooLargeError) {
        await markVersionFailed(documentVersionId, msg, claimedAttempt, {
          terminal: true,
        });
        return { success: false, message: msg };
      }
      await markVersionFailed(
        documentVersionId,
        `Download failed: ${msg}`,
        claimedAttempt,
      );
      throw downloadError;
    }
    logger.info(
      `[process-pdf-pages] Downloaded PDF: ${(pdfBuffer.length / 1024 / 1024).toFixed(2)} MB`,
    );
    safeUpdateStatus({ progress: 10, text: "Processing PDF pages..." });
    const conversionAbort = new AbortController();
    const conversionPromise = processPdfToPages(pdfBuffer, documentVersionId, {
      logPrefix: "[process-pdf-pages]",
      claimedAttempt,
      signal: conversionAbort.signal,
      onProgress: (progress, text) => {
        safeUpdateStatus({ progress, text });
      },
    });
    let conversionTimer: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
      conversionTimer = setTimeout(() => {
        // Stop the zombie's page loop at the next boundary instead of
        // letting it upload (and clean up) alongside the retry attempt.
        conversionAbort.abort();
        reject(
          new Error(
            `PDF conversion timed out after ${CONVERSION_TIMEOUT_MS / 60000} minutes`,
          ),
        );
      }, CONVERSION_TIMEOUT_MS);
    });
    const conversionWithCleanup = conversionPromise.finally(() =>
      clearTimeout(defined(conversionTimer)),
    );
    let pageCount: number;
    try {
      pageCount = await Promise.race([conversionWithCleanup, timeoutPromise]);
    } catch (conversionError) {
      // Already FAILED via processPdfToPages. Returning rather than throwing
      // stops Trigger re-downloading and re-counting the same PDF.
      if (conversionError instanceof PageLimitError) {
        stepLog(`Rejected: ${conversionError.message}`);
        return { success: false, message: docPageLimitMsg() };
      }
      if (conversionError instanceof PdfTooLargeError) {
        stepLog(`Rejected oversized: ${conversionError.message}`);
        return { success: false, message: conversionError.message };
      }
      const msg =
        conversionError instanceof Error
          ? conversionError.message
          : String(conversionError);
      stepLog(`Conversion failed: ${msg}`);
      await markVersionFailed(documentVersionId, msg, claimedAttempt);
      throw conversionError;
    }
    stepLog(`Completed successfully pageCount=${pageCount}`);
    return {
      success: true,
      message: "PDF pages processed successfully",
      pageCount,
    };
  },
});
