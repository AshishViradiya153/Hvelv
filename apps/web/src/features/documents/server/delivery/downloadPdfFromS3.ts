import "server-only";

import { db } from "@hvelv/db";

import { MAX_PDF_PROCESS_BYTES } from "@/lib/mupdf/runtime";
import { downloadFileFromS3 } from "@/lib/storage/download";
import { targetForVersionRow } from "@/lib/storage/versionKey";

/** S3 fetch with a caller timeout — raise `timeoutMs` for large files. */
export async function downloadPdfFromS3(
  documentVersionId: string,
  options?: { timeoutMs?: number | undefined; maxBytes?: number | undefined },
): Promise<Buffer> {
  const documentVersion = await db.query.DocumentVersion.findFirst({
    where: { id: documentVersionId },
    with: {
      document: {
        with: {
          Organization: true,
        },
      },
    },
  });

  if (!documentVersion) {
    throw new Error(`Document version ${documentVersionId} not found`);
  }

  if (!documentVersion.originalFilePath) {
    throw new Error(`Document version ${documentVersionId} has no file path`);
  }

  return downloadFileFromS3(
    documentVersion.originalFilePath,
    documentVersion.document.organizationId,
    {
      ...options,
      maxBytes: options?.maxBytes ?? MAX_PDF_PROCESS_BYTES,
      target: targetForVersionRow(documentVersion),
    },
  );
}
